import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/** Loja de exemplo: uma tela que depende de uma API, muda de cor e tem problemas de acessibilidade. */
const page = (color: string) => `<!doctype html><html lang="pt-BR"><title>Loja</title><link rel="stylesheet" href="/loja.css">
<body style="margin:0;font:16px sans-serif">
<h1 style="background:${color};margin:0;padding:20px">Pedidos</h1>
<p id="hora"></p><p id="lista">Carregando</p>
<button id="buscar">Buscar pedidos</button>
<img src="/logo.png" width="20" height="20"><input id="cupom">
<script>
  hora.textContent = 'Visita ' + Math.random()
  async function carregar() {
    lista.textContent = 'Carregando'
    try {
      const resposta = await fetch('/api/pedidos?token=segredo-url', { headers: { Authorization: 'Bearer segredo-header', 'X-Loja': '7' } })
      if (!resposta.ok) throw new Error('A API respondeu ' + resposta.status)
      const { itens } = await resposta.json()
      lista.textContent = itens.length ? itens.map((item) => item.nome).join(', ') : 'Nenhum pedido ainda'
    } catch (erro) {
      console.error('Falha na cobrança: ' + erro.message)
      lista.textContent = 'Tente de novo mais tarde'
    }
  }
  buscar.onclick = carregar
  carregar()
</script>`

export class Shop {
  color = '#dddddd'
  origin = ''
  /** Cabeçalhos das chamadas à API que chegaram ao servidor. */
  calls: { authorization: string | undefined; shop: string | string[] | undefined }[] = []
  private server!: Server

  async start(): Promise<void> {
    this.server = createServer((request, response) => {
      if (request.url?.startsWith('/api/pedidos')) {
        this.calls.push({ authorization: request.headers.authorization, shop: request.headers['x-loja'] })
        const allowed = request.headers.authorization === 'Bearer segredo-header' && request.url.includes('token=segredo-url')
        response.writeHead(allowed ? 200 : 401, { 'Content-Type': 'application/json' })
        response.end(allowed ? '{"itens":[{"nome":"Caneta","email":"ana@empresa.com"}],"total":1}' : '{"erro":"sem acesso"}')
      } else if (request.url === '/loja.css') response.writeHead(200, { 'Content-Type': 'text/css' }).end('#lista{color:#111}')
      else if (request.url === '/logo.png') response.writeHead(404).end()
      else response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page(this.color))
    })
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve))
    this.origin = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`
  }

  stop(): void {
    this.server?.closeAllConnections()
    this.server?.close()
  }
}
