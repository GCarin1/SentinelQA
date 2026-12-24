# frozen_string_literal: true

# Ambientes, dados e chamadas de API. Gerado pelo SentinelQA.
require 'json'
require 'net/http'
require 'uri'

module Dados
  RAIZ = File.expand_path('..', __dir__)
  arquivo = File.join(RAIZ, '.env')
  if File.exist?(arquivo)
    File.readlines(arquivo, encoding: 'UTF-8').each do |linha|
      nome, valor = linha.split('=', 2)
      next if valor.nil? || nome.strip.start_with?('#')

      ENV[nome.strip] ||= valor.strip.gsub(/\A["']|["']\z/, '')
    end
  end
  ESPERA = ENV.fetch('QA_ESPERA', '10').to_f
  AMBIENTES = JSON.parse(File.read(File.join(RAIZ, 'dados', 'ambientes.json'), encoding: 'UTF-8'))
  GERAIS = JSON.parse(File.read(File.join(RAIZ, 'dados', 'dados.json'), encoding: 'UTF-8'))
  ESCOLHIDO = ENV['QA_AMBIENTE'].to_s
  AMBIENTE = ESCOLHIDO.empty? ? AMBIENTES.first : AMBIENTES.find { |item| item['nome'] == ESCOLHIDO }
  raise "O ambiente #{ESCOLHIDO} não está em dados/ambientes.json." if AMBIENTE.nil? && !ESCOLHIDO.empty?

  module_function

  def variavel(nome)
    "QA_#{nome.unicode_normalize(:nfd).gsub(/\p{Mn}/, '').gsub(/[^a-zA-Z0-9]+/, '_').gsub(/\A_|_\z/, '').upcase}"
  end

  def achar(nome)
    [AMBIENTE, { 'dados' => GERAIS }, *AMBIENTES].compact.flat_map { |item| item['dados'] || [] }.find { |item| item['nome'] == nome }
  end

  # A variável do computador vale mais que o arquivo.
  def dado(nome)
    valor = ENV[variavel(nome)].to_s
    valor = achar(nome)&.dig('valor') if valor.empty?
    valor || raise("Preencha #{variavel(nome)} no arquivo .env.")
  end

  # Troca cada nome de dado escrito como <nome>.
  def completar(texto)
    texto.gsub(/<([^<>]+)>/) { achar(Regexp.last_match(1)) ? dado(Regexp.last_match(1)) : Regexp.last_match(0) }
  end

  def endereco(caminho)
    "#{AMBIENTE&.dig('site')}#{caminho}"
  end

  def api(caminho)
    base = AMBIENTE&.dig('api').to_s
    "#{base.empty? ? AMBIENTE&.dig('site') : base}#{caminho}"
  end

  # O texto como ele entra entre aspas em um corpo JSON.
  def em_json(texto)
    JSON.generate(texto)[1..-2]
  end

  def chamar(metodo, url, cabecalhos, corpo)
    uri = URI(url)
    pedido = Net::HTTPGenericRequest.new(metodo, !corpo.nil?, true, uri, cabecalhos)
    pedido.body = corpo if corpo
    resposta = Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == 'https', read_timeout: ESPERA * 3) { |http| http.request(pedido) }
    [resposta.code.to_i, resposta.body.to_s.dup.force_encoding('UTF-8')]
  end

  def como_texto(valor)
    return 'null' if valor.nil?
    return JSON.generate(valor) if valor.is_a?(Hash) || valor.is_a?(Array)

    valor.is_a?(Float) && valor == valor.to_i ? valor.to_i.to_s : valor.to_s
  end

  def conferir_resposta(recebido, texto, status, contem, campos)
    raise "A requisição retornou #{recebido}, e o esperado era #{status}." unless recebido == status
    raise "A resposta não contém \"#{contem}\"." if contem && !texto.include?(contem)
    return if campos.nil? || campos.empty?

    dados = JSON.parse(texto)
    campos.each do |caminho, esperado|
      atual = caminho.sub(/\A\$\.?/, '').scan(/[^.\[\]]+/).reduce(dados) do |parte, chave|
        case parte
        when Array then parte[Integer(chave, exception: false) || parte.size]
        when Hash then parte[chave]
        end
      end
      raise "O campo #{caminho} veio \"#{como_texto(atual)}\", e o esperado era \"#{esperado}\"." unless como_texto(atual) == esperado
    end
  end
end
