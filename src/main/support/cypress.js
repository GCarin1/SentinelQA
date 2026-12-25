// O que os testes fazem na página, com o Cypress. Gerado pelo SentinelQA.
import script from './leitura'

const ESPERA = Number(Cypress.expose('espera')) * 1000
const A_VISTA = ['pronto', 'encoberto', 'desabilitado']

// Formas de achar um elemento. Um seletor CSS também serve, escrito direto.
export const papel = (tipo, nome) => `papel=${tipo}|${nome}`
export const rotulo = (texto) => `rotulo=${texto}`
export const texto = (conteudo, tag = '') => `texto=${tag}|${conteudo}`
export const dentro = (onde, qual) => `dentro=${onde} >> ${qual}`

const { ambiente, gerais, nomes } = Cypress.expose('dados')
/** O arquivo de suporte e o de teste são carregados separados, então o que os dois usam fica na janela dos testes. */
const guardado = (window.__sentinelqa ??= { secretos: {}, simulacoes: [], valores: {} })
/** Os valores do .env chegam antes de cada teste. */
export const carregarDados = () => nomes.length && cy.env(nomes, { log: false }).then((valores) => void (guardado.secretos = valores))

export function dado(nome) {
  const valor = guardado.secretos[nome] || [...(ambiente?.dados ?? []), ...gerais].find((item) => item.nome === nome)?.valor
  if (valor === undefined) throw new Error(`Preencha o dado ${nome} no arquivo .env.`)
  return valor
}
/** Valor que uma requisição anterior guardou. Só existe na hora de rodar, dentro de cy.then. */
export function valorGuardado(nome) {
  if (!(nome in guardado.valores)) throw new Error(`Nenhum passo anterior guardou ${nome}.`)
  return guardado.valores[nome]
}
/** Troca cada nome de dado escrito como <nome>. */
export const completar = (texto) =>
  texto.replace(/<([^<>]+)>/g, (tudo, nome) => (nomes.includes(nome) || [...(ambiente?.dados ?? []), ...gerais].some((item) => item.nome === nome) ? dado(nome) : tudo))
export const endereco = (caminho) => (ambiente?.site ?? '') + caminho
export const api = (caminho) => (ambiente?.api || ambiente?.site || '') + caminho
/** O texto como ele entra entre aspas em um corpo JSON. */
export const emJson = (valor) => JSON.stringify(valor).slice(1, -1)

const naPagina = (janela) => janela.eval(script)
/** Tenta até dar certo, como as conferências do Cypress. */
const esperar = (condicao, mensagem) =>
  cy.window({ log: false, timeout: ESPERA }).should((janela) => {
    const certo = condicao(naPagina(janela), janela)
    if (!certo) throw new Error(typeof mensagem === 'function' ? mensagem() : mensagem)
  })

function achar(alvo, ...estados) {
  let estado = 'ausente'
  esperar((pagina) => estados.includes((estado = pagina.localizar([alvo]).state)), () => `O elemento ${alvo} está ${estado}.`)
  return cy.window({ log: false }).then((janela) => cy.wrap(janela.__sentinelTarget, { log: false }))
}

export const tamanho = (largura, altura) => cy.viewport(largura, altura)
export const abrir = (url) => cy.visit(url, { failOnStatusCode: false })
export const voltar = () => cy.go('back')
export const recarregar = () => cy.reload()
export const clicar = (alvo) => achar(alvo, 'pronto').click()
export const duploClique = (alvo) => achar(alvo, 'pronto').dblclick()

/** O Cypress não move o mouse de verdade: o navegador recebe o movimento pelo protocolo dele. */
const mouse = (type, alvo, extra = {}) =>
  achar(alvo, 'pronto').then((elemento) => {
    const quadro = window.parent.document.querySelector('iframe.aut-iframe')
    const moldura = quadro.getBoundingClientRect()
    const escala = moldura.width / quadro.offsetWidth
    const area = elemento[0].getBoundingClientRect()
    const x = moldura.x + (area.x + area.width / 2) * escala
    const y = moldura.y + (area.y + area.height / 2) * escala
    const enviar = (nome, params) => Cypress.automation('remote:debugger:protocol', { command: nome, params })
    return enviar('Input.dispatchMouseEvent', { type, x, y, ...extra })
  })
export const passarMouse = (alvo) => mouse('mouseMoved', alvo)
export function arrastar(alvo) {
  mouse('mouseMoved', alvo)
  mouse('mousePressed', alvo, { button: 'left', buttons: 1, clickCount: 1 })
}
export function soltar(alvo) {
  // Duas vezes: a página só reconhece o arrasto depois de o mouse andar.
  mouse('mouseMoved', alvo, { button: 'left', buttons: 1 })
  mouse('mouseMoved', alvo, { button: 'left', buttons: 1 })
  mouse('mouseReleased', alvo, { button: 'left', clickCount: 1 })
}
export function preencher(alvo, valor) {
  achar(alvo, 'pronto').then((elemento) => {
    const situacao = naPagina(elemento[0].ownerDocument.defaultView).preparar(valor)
    if (situacao === 'incompativel') throw new Error(`O elemento ${alvo} não aceita este texto.`)
    if (situacao === 'digitar' && valor) cy.wrap(elemento, { log: false }).type(valor, { parseSpecialCharSequences: false, delay: 0, log: false })
  })
}
export function selecionar(alvo, opcao) {
  achar(alvo, 'pronto').then((elemento) => {
    if (naPagina(elemento[0].ownerDocument.defaultView).escolher(opcao) !== 'pronto') throw new Error(`A lista ${alvo} não tem a opção "${opcao}".`)
  })
}
export function enviarArquivo(alvo, nome, { kb = 0, texto = '', base64 = '' } = {}) {
  achar(alvo, 'pronto').then((elemento) => {
    const janela = elemento[0].ownerDocument.defaultView
    if (naPagina(janela).arquivo() !== 'pronto') throw new Error(`Não há um campo de arquivo ligado a ${alvo}.`)
    const inicio = base64 ? Cypress.Buffer.from(base64, 'base64') : Cypress.Buffer.from(texto)
    const contents = Cypress.Buffer.concat([inicio, Cypress.Buffer.alloc(Math.max(0, kb * 1024 - inicio.length), ' ')])
    cy.wrap(janela.__sentinelTarget, { log: false }).selectFile({ contents, fileName: nome }, { force: true })
  })
}
export const tecla = (nome) => cy.press(nome)
export const verTexto = (conteudo) => esperar((pagina) => pagina.temTexto(conteudo), `O texto "${conteudo}" não apareceu na página.`)
export function naoVerTexto(conteudo) {
  // A ausência só vale depois que a página terminou de carregar.
  esperar((pagina) => pagina.parada(), 'A página não terminou de carregar.')
  esperar((pagina) => !pagina.temTexto(conteudo), `O texto "${conteudo}" apareceu na página.`)
}
export const verElemento = (alvo) => achar(alvo, ...A_VISTA, 'repetido')
export const verValor = (alvo, valor) =>
  esperar((pagina) => A_VISTA.includes(pagina.localizar([alvo]).state) && pagina.temValor(valor), `O elemento ${alvo} não mostra "${valor}".`)
export const verEstado = (alvo, estado) =>
  esperar((pagina) => {
    const achado = pagina.localizar([alvo]).state
    if (!A_VISTA.includes(achado)) return false
    return estado === 'recusado' ? pagina.recusado() : (achado === 'desabilitado') === (estado === 'desabilitado')
  }, `O elemento ${alvo} não está ${estado}.`)
/** O login termina em uma ação: espera a resposta do sistema, sem exigir uma tela conhecida. */
export function esperarEntrada() {
  const estado = () => cy.getCookies({ log: false }).then((cookies) => cy.window({ log: false }).then((janela) => JSON.stringify(cookies) + naPagina(janela).guardado()))
  const olhar = (antes, vez) =>
    estado().then((agora) => {
      if (agora === antes && vez < 25) cy.wait(200, { log: false }).then(() => olhar(antes, vez + 1))
    })
  estado().then((antes) => olhar(antes, 0))
  esperar((pagina) => pagina.parada(), 'A página não terminou de carregar.')
}
export function verTempo(medida, limite) {
  esperar((pagina) => pagina.parada(), 'A página não terminou de carregar.')
  cy.window({ log: false })
    .then((janela) => naPagina(janela).tempo(medida))
    .should((tempo) => {
      if (tempo === null || tempo < 0) throw new Error('O navegador não mediu o tempo da página.')
      expect(tempo, 'tempo da página em milissegundos').to.be.at.most(limite * 1000)
    })
}
export const verEndereco = (trecho) => cy.url({ timeout: ESPERA }).should('include', trecho)

const comoTexto = (valor) => (typeof valor === 'object' && valor !== null ? JSON.stringify(valor) : String(valor))
export function requisicao(metodo, url, { status, cabecalhos = {}, corpo, contem, campos = {}, guardar = {} }) {
  const headers = corpo && !Object.keys(cabecalhos).some((nome) => /^content-type$/i.test(nome)) ? { 'Content-Type': 'application/json', ...cabecalhos } : cabecalhos
  cy.request({ method: metodo, url, headers, body: corpo, failOnStatusCode: false }).then((resposta) => {
    expect(resposta.status, 'status da resposta').to.equal(status)
    if (contem) expect(typeof resposta.body === 'string' ? resposta.body : JSON.stringify(resposta.body)).to.include(contem)
    const dados = typeof resposta.body === 'string' && Object.keys({ ...campos, ...guardar }).length ? JSON.parse(resposta.body) : resposta.body
    const ler = (caminho) => caminho.replace(/^\$\.?/, '').match(/[^.[\]]+/g).reduce((parte, chave) => parte?.[chave], dados)
    for (const [nome, caminho] of Object.entries(guardar)) {
      const valor = ler(caminho)
      if (valor === undefined || valor === null || valor === '') throw new Error(`A resposta não trouxe o valor de ${nome}.`)
      guardado.valores[nome] = comoTexto(valor)
    }
    for (const [caminho, esperado] of Object.entries(campos)) expect(comoTexto(ler(caminho)), caminho).to.equal(esperado)
  })
}

export const limparSimulacoes = () => void (guardado.simulacoes = [])
export function simular(efeito, url, { metodo = '', status = 200, corpo = '', segundos = 0 } = {}) {
  const regra = { ativa: true }
  cy.then(() => void guardado.simulacoes.push(regra))
  cy.intercept({ url: '**', resourceType: /xhr|fetch/ }, (pedido) => {
    if (!regra.ativa || !pedido.url.includes(url) || (metodo && pedido.method !== metodo)) return
    if (efeito === 'sem-conexao') return pedido.destroy()
    if (efeito === 'lenta') return pedido.on('response', (resposta) => void resposta.setDelay(segundos * 1000))
    let tipo = 'text/plain; charset=utf-8'
    try {
      JSON.parse(corpo)
      tipo = 'application/json'
    } catch {
      // Um texto qualquer também serve de resposta.
    }
    pedido.reply({ statusCode: status, body: corpo, headers: { 'access-control-allow-origin': '*', 'content-type': tipo } })
  })
}
export const pararSimulacao = () => cy.then(() => guardado.simulacoes.forEach((regra) => (regra.ativa = false)))
