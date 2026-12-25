import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
let slow = false
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window.sentinel as any)[method as string](...(values as unknown[])), [name, args] as const)
const server = createServer((_request, response) => {
  // O título sai logo; o conteúdo principal vem depois, pelo script da página.
  const wait = slow ? 1200 : 0
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<!doctype html><p>Loja</p><script>setTimeout(() => { document.body.insertAdjacentHTML('beforeend', '<h1 style="font-size:60px">Carrinho com três itens</h1>') }, ${wait})</script>`)
})
let origin = ''

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server.close()
}, 20_000)

it('passa quando a página é rápida, falha quando demora e guarda o histórico', async () => {
  const { id } = await api<any>('saveTest', {
    id: null, feature: 'Loja', name: 'Carrinho rápido', folder: '', tags: [], covers: [], examples: null,
    steps: [{ action: 'abrir', url: `${origin}/carrinho?token=segredo` }, { action: 'ver-texto', value: 'Carrinho com três itens' }, { action: 'ver-tempo', metric: 'servidor', limit: 5 }, { action: 'ver-tempo', metric: 'conteudo', limit: 1 }],
  })
  for (const testBrowser of ['embutido', 'chrome']) {
    await api('setSettings', { testBrowser, testWindow: false })
    slow = false
    expect((await api<any>("runTest", id)).lastRun.message).toBeNull()
    slow = true
    const { lastRun } = await api<any>('runTest', id)
    expect(lastRun).toMatchObject({ ok: false, failedStep: 3 })
    expect(lastRun.message).toMatch(/^O conteúdo principal aparece em 1,\d+ s, e o limite é 1 s\.$/)
  }
  await ui.reload()
  await ui.getByRole('button', { name: 'Testes', exact: true }).click()
  await sentinel.openItem('Carrinho rápido')
  const times = ui.getByRole('region', { name: 'Tempo das páginas' })
  await times.scrollIntoViewIfNeeded()
  expect(await times.getByRole('listitem').count()).toBe(8)
  expect(await times.getByLabel(/acima do limite/).count()).toBe(2)
  expect(await times.innerText()).toMatch(/\/carrinho\s/)
  expect(await times.innerText()).not.toContain('segredo')
  await sentinel.uiShot('tempo-paginas')
}, 90_000)
