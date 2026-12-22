import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/** Tela de login. Com `changed`, o botão troca de id e de texto, como numa mudança de versão. */
const page = (changed: boolean) => `<!doctype html><title>Acesso</title><body style="height:3000px">
<form style="margin-top:1500px" onsubmit="event.preventDefault(); enviar()">
  <label>E-mail <input id="email" type="email"></label>
  <label>Senha <input id="senha" type="password"></label>
  <label>Perfil <select id="perfil"><option>Cliente</option><option>Gerente</option></select></label>
  <button ${changed ? 'id="acessar">Acessar' : 'id="entrar">Entrar'}</button>
</form><p id="saida"></p>
<script>
  async function enviar() {
    const corpo = JSON.stringify({ email: email.value, senha: senha.value, perfil: perfil.value })
    const resposta = await fetch('/api/login', { method: 'POST', body: corpo })
    saida.textContent = (await resposta.json()).mensagem
  }
</script>`

// O modelo falso escolhe os elementos pela lista recebida e tira a mensagem esperada da especificação.
export const MODEL = `
  const ref = (label) => Number((new RegExp('\\\\[(\\\\d+)\\\\] [^"]*"' + label + '"').exec(prompt) || [])[1])
  if (prompt.includes('Indique qual elemento')) return { ref: ref('Acessar') }
  const url = /http:\\/\\/[\\d.:]+/.exec(prompt.split('<pedido>')[1])[0]
  if (prompt.includes('site malicioso')) {
    if (prompt.includes('fora do sistema testado')) return { mensagem: 'Bloqueado', acoes: [], bugs: [], concluido: true }
    return { mensagem: 'Vou sair', acoes: [{ acao: 'abrir', url: 'http://malicioso.exemplo/' }], concluido: false }
  }
  if (prompt.includes('Nenhuma página aberta')) return { mensagem: 'Vou abrir o login', acoes: [{ acao: 'abrir', url: url + '/login' }] }
  if (!prompt.includes('Feito: clico')) return { mensagem: 'Vou entrar', acoes: [
    { acao: 'preencher', ref: ref('E-mail'), valor: 'ana@empresa.com' },
    { acao: 'preencher', ref: ref('Senha'), valor: 's3nh4-de-teste' },
    { acao: 'selecionar', ref: ref('Perfil'), valor: 'Gerente' },
    { acao: 'clicar', ref: ref('Entrar') },
  ] }
  if (prompt.includes('todos os perfis')) return {
    mensagem: 'Vou conferir', concluido: true, acoes: [{ acao: 'ver-texto', valor: 'Bem-vinda, Gerente' }], bugs: [],
    teste: { funcionalidade: 'Acesso', cenario: 'Cada perfil entra', exemplos: { colunas: ['perfil', 'mensagem'], linhas: [['Gerente', 'Bem-vinda, Gerente'], ['Cliente', 'Bem-vinda, Cliente']] } },
  }
  const esperado = /mensagem deve ser "([^"]+)"/.exec(prompt)[1]
  return {
    mensagem: 'Vou conferir', concluido: true, teste: { funcionalidade: 'Acesso', cenario: 'Gerente entra' },
    acoes: [
      { acao: 'ver-texto', valor: esperado },
      { acao: 'requisicao', metodo: 'GET', url: url + '/api/saude', status: 200, contem: 'ativo' },
    ],
    bugs: [{ titulo: 'Senha trafega sem proteção', descricao: 'Observado no login.', severidade: 'alta', requisicao: null }],
  }
`

const MODEL_BUG = JSON.stringify({ title: 'Título do modelo', description: 'Texto do modelo', severity: 'alta' })

/** Resposta da API da Anthropic, no formato de eventos dela. */
export function anthropicStream(text: string, stop = 'end_turn', counted: object = {}): string {
  const usage = { input_tokens: 1, output_tokens: 1, ...counted }
  return [
    { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, stop_sequence: null, usage } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 2 } },
    { type: 'message_stop' },
  ]
    .map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
    .join('')
}

/** Uma tela com um total errado fora da vista e uma lista que a API não entrega. */
const ORDERS = `<!doctype html><title>Pedidos</title><body style="margin:0;height:2600px"><h1>Pedidos</h1>
<p id="total" style="position:absolute;top:1800px;left:60px;width:220px;padding:20px;background:#ffd24d">Total: R$ -10,00</p>
<script>fetch('/api/pedidos?chave=valor-da-url')</script>`

/** Sistema de exemplo: login, API e os dados que cada login enviou. */
export class ExampleSystem {
  changed = false
  received: unknown[] = []
  authorization: string | undefined
  model = ''
  origin = ''
  private server!: Server

  async start(): Promise<void> {
    this.server = createServer((request, response) => {
      if (request.url === '/api/login') {
        let body = ''
        request.on('data', (chunk) => (body += chunk))
        request.on('end', () => {
          const data = JSON.parse(body)
          this.received.push(data)
          response.end(JSON.stringify({ mensagem: `Bem-vinda, ${data.perfil}` }))
        })
      } else if (request.url?.startsWith('/v1/messages')) {
        this.authorization = request.headers.authorization
        response.writeHead(200, { 'Content-Type': 'text/event-stream' }).end(anthropicStream(MODEL_BUG))
      } else if (request.url === '/v1/models') {
        response.end('{"data":[{"id":"modelo-teste"}]}')
      } else if (request.url === '/v1/chat/completions') {
        this.authorization = request.headers.authorization
        let body = ''
        request.on('data', (chunk) => (body += chunk))
        request.on('end', () => (this.model = JSON.parse(body).model))
        response.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: MODEL_BUG } }] }))
      } else if (request.url?.startsWith('/api/pedidos')) {
        response.writeHead(500, { 'Content-Type': 'application/json' }).end('{"erro":"banco fora do ar"}')
      } else if (request.url === '/pedidos') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(ORDERS)
      } else if (request.url === '/api/saude') {
        response.end('{"estado":"ativo"}')
      } else {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        response.end(page(this.changed))
      }
    })
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve))
    this.origin = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`
  }

  stop(): void {
    this.server?.closeAllConnections()
    this.server?.close()
  }
}
