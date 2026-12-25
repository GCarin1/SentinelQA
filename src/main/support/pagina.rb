# frozen_string_literal: true

# O que os testes fazem na página, com o Selenium. Gerado pelo SentinelQA.
require 'fileutils'
require 'selenium-webdriver'
require 'tmpdir'
require_relative 'dados'

# Formas de achar um elemento. Um seletor CSS também serve, escrito direto.
module Achar
  module_function

  def papel(tipo, nome) = "papel=#{tipo}|#{nome}"
  def rotulo(texto) = "rotulo=#{texto}"
  def texto(conteudo, tag = '') = "texto=#{tag}|#{conteudo}"
  def dentro(onde, qual) = "dentro=#{onde} >> #{qual}"
end

class Pagina
  SCRIPT = File.read(File.join(__dir__, 'pagina.js'), encoding: 'UTF-8')
  TECLAS = { 'Enter' => :enter, 'Tab' => :tab, 'Escape' => :escape, 'ArrowDown' => :arrow_down, 'ArrowUp' => :arrow_up }.freeze
  A_VISTA = %w[pronto encoberto desabilitado].freeze

  attr_reader :navegador

  def self.abrir_navegador
    opcoes = Selenium::WebDriver::Chrome::Options.new
    opcoes.add_argument('--headless=new') unless ENV['QA_MOSTRAR'] == '1'
    opcoes.binary = ENV['QA_CHROME'] if ENV['QA_CHROME']
    ENV.fetch('QA_OPCOES_DO_CHROME', '').split.each { |opcao| opcoes.add_argument(opcao) }
    navegador = Selenium::WebDriver.for(:chrome, options: opcoes)
    navegador.manage.window.resize_to(1280, 800)
    navegador
  end

  def initialize(navegador)
    @navegador = navegador
  end

  def tamanho(largura, altura)
    navegador.execute_cdp('Emulation.setDeviceMetricsOverride', width: largura, height: altura, deviceScaleFactor: 0, mobile: false)
  end

  def abrir(url) = navegador.get(url)
  def voltar = navegador.navigate.back
  def recarregar = navegador.navigate.refresh
  def clicar(alvo) = achar(alvo, 'pronto').click

  def duplo_clique(alvo) = navegador.action.double_click(achar(alvo, 'pronto')).perform
  def passar_mouse(alvo) = navegador.action.move_to(achar(alvo, 'pronto')).perform

  # O arrasto nativo do navegador só funciona com todos os movimentos juntos, em soltar.
  def arrastar(alvo)
    achar(alvo, 'pronto')
    navegador.execute_script('window.__sentinelArrastado = window.__sentinelTarget')
  end

  def soltar(alvo)
    destino = achar(alvo, 'pronto')
    origem = navegador.execute_script('return window.__sentinelArrastado')
    # Os passos curtos fazem a página reconhecer o arrasto.
    navegador.action.click_and_hold(origem).move_by(5, 5).move_to(destino).move_by(1, 1).release.perform
  end

  def preencher(alvo, valor)
    elemento = achar(alvo, 'pronto')
    situacao = js('preparar', valor)
    raise "O elemento #{alvo} não aceita este texto." if situacao == 'incompativel'

    elemento.send_keys(valor) if situacao == 'digitar'
  end

  def selecionar(alvo, opcao)
    achar(alvo, 'pronto')
    raise "A lista #{alvo} não tem a opção \"#{opcao}\"." unless js('escolher', opcao) == 'pronto'
  end

  def enviar_arquivo(alvo, nome, kb: 0, texto: '', base64: '')
    achar(alvo, 'pronto')
    raise "Não há um campo de arquivo ligado a #{alvo}." unless js('arquivo') == 'pronto'

    inicio = base64.empty? ? texto.b : base64.unpack1('m')
    caminho = File.join(Dir.mktmpdir('testes-'), File.basename(nome))
    File.binwrite(caminho, inicio.ljust((kb * 1024).round))
    at_exit { FileUtils.rm_rf(File.dirname(caminho)) }
    navegador.execute_script('return window.__sentinelTarget').send_keys(caminho)
  end

  def tecla(nome) = navegador.action.send_keys(TECLAS.fetch(nome)).perform

  def ver_texto(conteudo)
    esperar(-> { "O texto \"#{conteudo}\" não apareceu na página." }) { js('temTexto', conteudo) }
  end

  def nao_ver_texto(conteudo)
    # A ausência só vale depois que a página terminou de carregar.
    esperar(-> { 'A página não terminou de carregar.' }) { js('parada') }
    esperar(-> { "O texto \"#{conteudo}\" apareceu na página." }) { !js('temTexto', conteudo) }
  end

  def ver_elemento(alvo) = achar(alvo, *A_VISTA, 'repetido')

  def ver_valor(alvo, valor)
    esperar(-> { "O elemento #{alvo} não mostra \"#{valor}\"." }) { A_VISTA.include?(js('localizar', [alvo])['state']) && js('temValor', valor) }
  end

  def ver_estado(alvo, estado)
    esperar(-> { "O elemento #{alvo} não está #{estado}." }) do
      achado = js('localizar', [alvo])['state']
      next false unless A_VISTA.include?(achado)

      estado == 'recusado' ? js('recusado') : (achado == 'desabilitado') == (estado == 'desabilitado')
    end
  end

  # O login termina em uma ação: espera a resposta do sistema, sem exigir uma tela conhecida.
  def esperar_entrada
    estado = -> { navegador.manage.all_cookies.to_s + js('guardado') }
    antes = estado.call
    25.times do
      sleep 0.2
      break if estado.call != antes
    rescue Selenium::WebDriver::Error::JavascriptError
      nil
    end
    esperar(-> { 'A página não terminou de carregar.' }) { js('parada') }
  end

  def ver_tempo(medida, limite)
    esperar(-> { 'A página não terminou de carregar.' }) { js('parada') }
    tempo = js('tempo', medida)
    raise 'O navegador não mediu o tempo da página.' if tempo.nil? || tempo.negative?
    raise "A página levou #{(tempo / 1000.0).round(2)} s, e o limite é #{limite} s." if tempo > limite * 1000
  end

  def ver_endereco(trecho)
    esperar(-> { "O endereço é #{navegador.current_url} e não contém #{trecho}." }) { navegador.current_url.include?(trecho) }
  end

  def requisicao(metodo, url, status:, cabecalhos: {}, corpo: nil, contem: nil, campos: {}, guardar: {})
    cabecalhos = { 'Content-Type' => 'application/json' }.merge(cabecalhos) if corpo && cabecalhos.none? { |nome, _| nome.casecmp?('content-type') }
    # A chamada usa a sessão aberta no navegador.
    sessao = navegador.execute_cdp('Network.getCookies', urls: [url])['cookies']
    if sessao.any? && cabecalhos.none? { |nome, _| nome.casecmp?('cookie') }
      cabecalhos = cabecalhos.merge('Cookie' => sessao.map { |item| "#{item['name']}=#{item['value']}" }.join('; '))
    end
    Dados.conferir_resposta(*Dados.chamar(metodo, url, cabecalhos, corpo), status, contem, campos, guardar)
  end

  private

  def js(nome, *valores) = navegador.execute_script("return (#{SCRIPT}).#{nome}(...arguments)", *valores)

  # Tenta até dar certo. A página pode estar trocando no meio de uma tentativa.
  def esperar(mensagem)
    fim = Process.clock_gettime(Process::CLOCK_MONOTONIC) + Dados::ESPERA
    loop do
      begin
        return if yield
      rescue Selenium::WebDriver::Error::JavascriptError, Selenium::WebDriver::Error::StaleElementReferenceError
        nil
      end
      raise mensagem.call if Process.clock_gettime(Process::CLOCK_MONOTONIC) > fim

      sleep 0.2
    end
  end

  def achar(alvo, *estados)
    estado = 'ausente'
    esperar(-> { "O elemento #{alvo} está #{estado}." }) do
      estado = js('localizar', [alvo])['state']
      estados.include?(estado)
    end
    navegador.execute_script('return window.__sentinelTarget')
  end
end
