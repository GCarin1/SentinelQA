import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'

const PAGE = `<!doctype html><html lang="pt-BR"><title>Pedidos</title><body style="margin:20px;font:18px sans-serif">
<h1 id="titulo">Meus pedidos</h1><p>Cliente: <b id="cliente"></b></p>
<table cellpadding="12"><tbody id="linhas"></tbody></table>
<button id="mais">Ver mais</button><p id="extra">-</p><p id="consulta"></p><input id="senha" type="password" value="abc">
<script>
  const nomes = { PENDING: 'Pendente', PAID: 'Pago', LATE: 'Atrasado' }
  const real = (valor) => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const json = async (url, dados) => (await fetch(url, dados)).json()
  json('/api/pedidos?hora=' + Date.now()).then(({ cliente, itens }) => {
    document.getElementById('cliente').textContent = cliente.nome
    linhas.innerHTML = itens.map((item) => '<tr><td>' + item.nome + '</td><td class="situacao">' + nomes[item.status] + '</td><td class="total">' + real(item.total) + '</td></tr>').join('')
  })
  for (const consulta of ['um', 'dois']) json('/graphql', { method: 'POST', body: consulta }).then((dados) => { if (consulta === 'um') document.getElementById('consulta').textContent = dados.resultado })
  mais.onclick = () => json('/api/extra').then(({ recado }) => (extra.textContent = recado))
</script>`

/** A IA de mentira escolhe o campo pela linha da tabela, como uma de verdade faria, e guarda o que recebeu. */
const sentinel = new TestApp(`
  require('node:fs').appendFileSync(process.env.PEDIDOS_IA, prompt + '\\n=====\\n')
  if (!prompt.includes('<valor_novo>\\nAtrasado')) return { trocas: [], motivo: 'O texto é fixo da página.' }
  return { trocas: [{ campo: Number(/(\\d+)\\. itens\\[1\\]\\.status/.exec(prompt)[1]), valor: 'LATE' }] }
`)
const asked = join(sentinel.dir, 'pedidos-ia.txt')
process.env['PEDIDOS_IA'] = asked
let ui: TestApp['ui']
let server: Server
let origin = ''
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const panel = () => ui.getByLabel('Mudar valor pela API', { exact: true })
const wanted = () => ui.getByLabel('Valor novo na tela')
const inSite = <T>(code: string): Promise<T> =>
  sentinel.app.evaluate(({ webContents }, [script, base]) => webContents.getAllWebContents().find((wc) => wc.getURL().startsWith(base!))!.executeJavaScript(script!), [code, origin])
const text = (selector: string) => inSite<string>(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? ''`)

/** Botão direito no meio do elemento e "Mudar este valor pela API". */
async function choose(selector: string): Promise<void> {
  await sentinel.app.evaluate(() => void ((globalThis as any).menu = null))
  const scale = await sentinel.app.evaluate(({ webContents }, base) => webContents.getAllWebContents().find((wc) => wc.getURL().startsWith(base))!.getZoomFactor(), origin)
  const [x, y] = await inSite<number[]>(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`)
  await sentinel.app.evaluate(
    ({ webContents }, [px, py, base]) => {
      const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith(base))!
      const at = { x: px, y: py, button: 'right', clickCount: 1 } as const
      wc.sendInputEvent({ type: 'mouseDown', ...at })
      wc.sendInputEvent({ type: 'mouseUp', ...at })
    },
    [Math.round(x! * scale), Math.round(y! * scale), origin] as const,
  )
  await expect.poll(() => sentinel.app.evaluate(() => Boolean((globalThis as any).menu))).toBe(true)
  await sentinel.app.evaluate(() => (globalThis as any).menu.items.find((item: any) => item.label === 'Mudar este valor pela API').click())
}
async function change(selector: string, value: string): Promise<void> {
  await choose(selector)
  await panel().waitFor()
  await wanted().fill(value)
  await button('Ver na tela').click()
}

beforeAll(async () => {
  server = createServer((request, response) => {
    const json = (body: object) => response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
    if (request.url?.startsWith('/api/pedidos'))
      return json({ cliente: { nome: 'Ana', email: 'ana@empresa.com' }, itens: [{ nome: 'Caneta', status: 'PENDING', total: 1234.5 }, { nome: 'Caderno', status: 'PENDING', total: 20 }] })
    if (request.url === '/api/extra') return json({ recado: 'Nada novo por aqui' })
    if (request.url === '/graphql') return void request.on('data', (sent) => json({ resultado: `Consulta ${sent}` }))
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  await sentinel.app.evaluate(({ Menu }) => void (Menu.prototype.popup = function (this: any) { (globalThis as any).menu = this }))
  await ui.getByLabel('Endereço').fill(origin)
  await ui.getByLabel('Endereço').press('Enter')
  await vi.waitFor(async () => expect(await text('#cliente')).toBe('Ana'), 10_000)
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('um valor de origem evidente muda sem IA, e o seguinte se soma a ele', async () => {
  await change('#cliente', 'Joana')
  await ui.getByText('O valor novo está na tela.').waitFor()
  expect(await text('#cliente')).toBe('Joana')
  await ui.getByText('Campo achado sem usar IA.').waitFor()
  await change('tr:nth-child(1) .total', 'R$ 9,90')
  await ui.getByText('O valor novo está na tela.').waitFor()
  expect([await text('#cliente'), await text('tr:nth-child(1) .total')]).toEqual(['Joana', 'R$\u00a09,90'])
  expect(await ui.locator('.simulations li').count()).toBeLessThan(2)
  if (process.env['SHOTS_DIR']) await ui.screenshot({ path: join(process.env['SHOTS_DIR'], 'mudar-valor.png') })
})

it('quando a tela mostra o campo de outro jeito, a IA acha o campo sem receber dados pessoais', async () => {
  await change('tr:nth-child(2) .situacao', 'Atrasado')
  await ui.getByText('O valor novo está na tela.').waitFor()
  expect(await inSite<string[]>(`[...document.querySelectorAll('.situacao')].map((el) => el.innerText)`)).toEqual(['Pendente', 'Atrasado'])
  await ui.getByText('Campo escolhido pela IA.').waitFor()
  const { readFileSync } = await import('node:fs')
  const prompt = readFileSync(asked, 'utf8')
  expect(prompt).toContain('Caderno Pendente R$ 20,00')
  expect(prompt).not.toContain('ana@empresa.com')
  const runs = await ui.evaluate(() => (window as any).sentinel.agentRuns?.() ?? null)
  if (runs) expect(JSON.stringify(runs)).toContain('Mudar valor da tela')
})

it('uma chamada que depende de um clique fica simulada, e a tela pede para repetir a ação', async () => {
  await inSite('mais.click()')
  await expect.poll(() => text('#extra')).toBe('Nada novo por aqui')
  await change('#extra', 'Chegou uma promoção')
  await ui.getByText('Repita a ação que mostra este valor.').waitFor({ timeout: 15_000 })
  await inSite('mais.click()')
  await expect.poll(() => text('#extra')).toBe('Chegou uma promoção')
  await button('Voltar à resposta real').click()
  await expect.poll(() => text('#extra')).toBe('-')
  await inSite('mais.click()')
  await expect.poll(() => text('#extra')).toBe('Nada novo por aqui')
  // As outras simulações continuam.
  expect(await text('#cliente')).toBe('Joana')
})

it('diz por que não dá quando o texto é fixo, a chamada é compartilhada ou o campo é uma senha', async () => {
  await change('#titulo', 'Outro título')
  await panel().getByText('O texto é fixo da página.').waitFor()
  await change('#consulta', 'Outra')
  await panel().getByText('para pedidos diferentes').waitFor()
  await choose('#senha')
  await ui.getByText('Uma senha não pode ser mudada pela API.').waitFor()
  await button('Fechar a mudança de valor').click()
  await expect.poll(() => panel().count()).toBe(0)
})
