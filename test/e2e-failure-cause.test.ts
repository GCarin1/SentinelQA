import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'

vi.setConfig({ testTimeout: 60_000 })
process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

// A resposta só acerta quando o pedido traz a chamada que falhou.
const sentinel = new TestApp(`
  if (!prompt.includes('<falha_do_teste>')) return { title: 'x', description: 'y', severity: 'media' }
  const call = /POST \\S+ -> 500[^\\n]*/.exec(prompt)
  if (prompt.includes('segredo-da-ana')) return { causa: 'teste', certeza: 'alta', motivo: 'A senha saiu.' }
  return { causa: call ? 'sistema' : 'ambiente', certeza: 'alta', motivo: 'O sistema recusou o pedido.', sinais: [call ? call[0].replace(/https?:\\/\\/[^/]+/, '') : 'nada'] }
`)
let ui: TestApp['ui']
const server = createServer((request, response) => {
  if (request.url!.startsWith('/api')) return void response.writeHead(500, { 'content-type': 'application/json' }).end('{"erro":"estoque"}')
  response.setHeader('content-type', 'text/html; charset=utf-8').end(`<!doctype html><title>Loja</title><h1>Carrinho</h1><input id="senha" type="password"><button id="novo" onclick="fetch('/api/pedidos?t=segredo-da-ana',{method:'POST'}).then(r=>{if(!r.ok)out.textContent='Não foi possível criar o pedido.'})">Comprar</button><p id="out"></p>`)
})
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
let id = 0

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const store = new Store(join(sentinel.dir, 'dados'))
  id = store.addTest({ feature: 'Compra', name: 'Cria o pedido', viewport: { width: 800, height: 600 }, steps: [
    { action: 'abrir', url: origin },
    { action: 'preencher', target: { label: 'Senha', selectors: ['#senha'] }, value: 'segredo-da-ana', secret: true },
    { action: 'clicar', target: { label: 'Comprar', selectors: ['#novo'] } },
    { action: 'ver-texto', value: 'Pedido criado' },
  ] }).id
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
afterAll(async () => {
  await sentinel.app.close()
  server.closeAllConnections()
  server.close()
})

it('a IA sugere a causa com os fatos da execução, e a pessoa decide', async () => {
  for (const testBrowser of ['chrome', 'embutido']) {
    await api('setSettings', { ...(await api<any>('getSettings')), testBrowser })
    const { lastRun } = await api<any>('runTest', id)
    expect(lastRun, testBrowser).toMatchObject({ ok: false, failedStep: 3, seen: { text: expect.stringContaining('Não foi possível criar') } })
    expect(lastRun.seen.calls, testBrowser).toEqual([expect.stringMatching(/^POST http\S+\/api\/pedidos -> 500: \{ "erro": "estoque" \}$/)])
    expect(JSON.stringify(lastRun)).not.toContain('segredo-da-ana')
  }
  await ui.locator('.sidebar .nav', { hasText: /^\s*Testes(?! manuais)/ }).click()
  await ui.locator(`[data-row="${id}"]`).click()
  const cause = ui.getByRole('region', { name: 'De onde veio a falha' })
  await cause.getByRole('button', { name: 'Explicar com IA' }).click()
  await cause.getByText('O sistema recusou o pedido.').waitFor()
  await cause.getByText('POST /api/pedidos').waitFor()
  await cause.scrollIntoViewIfNeeded()
  if (process.env['SHOTS_DIR']) await ui.screenshot({ path: join(process.env['SHOTS_DIR'], 'causa.png') })
  // A sugestão não decide nada.
  expect((await api<any[]>('listTests')).find((test) => test.id === id).lastRun.cause).toBeUndefined()
  await cause.getByRole('button', { name: 'Defeito do sistema' }).click()
  await cause.getByText('Decidido por você. Relate como bug.').waitFor()
  // A captura da falha continua depois da decisão.
  expect(await api('failureImage', id)).toBeTruthy()
  expect((await api<any>('runTest', id)).lastRun).not.toHaveProperty('cause')
})
