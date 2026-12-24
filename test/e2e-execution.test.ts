import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'
import { chrome } from './chrome'

process.env['SENTINELQA_CHROME'] ??= chrome ?? ''

const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
let origin = ''
/** Quantas vezes o pedido ainda sai errado. */
let broken = 0
const SIZE = 100_000
const server = createServer((request, response) => {
  if (request.url === '/dados') return void response.end('x'.repeat(SIZE))
  if (request.url === '/nunca') return
  response.setHeader('content-type', 'text/html; charset=utf-8')
  if (request.url === '/pedido') return void response.end(`<h1>Carrinho</h1><p>${broken-- > 0 ? 'Não foi possível enviar' : 'Pedido enviado'}</p>`)
  if (request.url === '/lento') return void response.end(`<h1>Loja</h1><script>setTimeout(() => document.body.append('Promoção do dia'), 8000)</script>`)
  // O tempo até a página abrir e a resposta de uma chamada chegar.
  response.end(`<h1>Loja</h1><p id="tempo"></p><script>const inicio = Date.now(); fetch('/dados').then((r) => r.text()).then(() => (tempo.textContent = Date.now() - inicio > 1500 ? 'Demorou muito' : Date.now() - inicio > 450 ? 'Demorou um pouco' : 'Foi rápido'))</script>`)
})
const api = <T>(name: string, ...args: unknown[]): Promise<T> =>
  ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const make = (name: string, value: string, path = '/') =>
  api<{ id: number }>('saveTest', { id: null, feature: 'Loja', name, folder: '', tags: [], covers: [], examples: null, steps: [{ action: 'abrir', url: origin + path }, { action: 'ver-texto', value }] })
type Run = { ok: boolean; message: string | null; network?: string; attempts?: number; durationMs: number }
const run = async (id: number) => (await api<{ lastRun: Run }>('runTest', id)).lastRun
const network = () => ui.getByLabel('Condição da rede')
/** Quanto o site aberto leva para baixar a resposta, medido dentro dele. */
const measure = () =>
  sentinel.app.evaluate(async ({ webContents }, site) => {
    const page = webContents.getAllWebContents().find((item) => item.getURL().startsWith(site))!
    return page.executeJavaScript(`(async () => { const t = performance.now(); try { await (await fetch('/dados', { cache: 'no-store' })).text(); return Math.round(performance.now() - t) } catch { return navigator.onLine ? -1 : -2 } })()`) as Promise<number>
  }, origin)

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  await api('setSettings', { testWatch: false })
}, 40_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close().catch(() => {})
  server.closeAllConnections()
  server.close()
}, 20_000)

it('no navegador embutido, a rede muda de verdade, aparece na faixa e volta ao normal', async () => {
  await api('navigate', origin)
  expect(await measure()).toBeLessThan(300)
  await network().selectOption('Internet lenta')
  const bar = ui.getByRole('group', { name: 'Simulações ligadas' })
  await bar.getByText('Internet lenta ligada. O site demora mais que o normal.').waitFor()
  expect(await measure()).toBeGreaterThan(2_000)
  sentinel.shot('navegador-lenta')
  await network().selectOption('3G')
  await bar.getByText('3G ligado.').waitFor()
  const mobile = await measure()
  expect(mobile).toBeGreaterThan(500)
  expect(mobile).toBeLessThan(2_000)
  await network().selectOption('Sem conexão')
  await bar.getByText('Sem conexão.').waitFor()
  expect(await measure()).toBe(-2)
  await api('navigate', origin).catch(() => {})
  await ui.locator('.stage').getByText('A condição Sem conexão está ligada.').waitFor()
  await sentinel.uiShot('navegador-sem-conexao')
  await bar.getByRole('button', { name: 'Voltar ao normal' }).click()
  await bar.waitFor({ state: 'detached' })
  expect(await network().evaluate((element) => element === document.activeElement)).toBe(true)
  await api('navigate', origin)
  expect(await measure()).toBeLessThan(300)
}, 60_000)

it('o teste usa a rede escolhida para ele, e a da pessoa volta no fim, também depois de interromper', async () => {
  await network().selectOption('3G')
  await ui.getByText('3G ligado.').waitFor()
  const quick = await make('Rede normal', 'Foi rápido')
  const slow = await make('Rede lenta', 'Demorou muito')
  expect(await run(quick.id)).toMatchObject({ ok: true })
  await api('setSettings', { network: 'lenta' })
  expect(await run(slow.id)).toMatchObject({ ok: true, network: 'lenta' })
  await api('setSettings', { network: 'sem-conexao', stepWait: 3 })
  expect(await run(quick.id)).toMatchObject({ ok: false, network: 'sem-conexao', message: expect.stringContaining('A condição Sem conexão está ligada.') })
  expect(await network().inputValue()).toBe('3g')
  await api('setSettings', { network: 'lenta' })
  const stuck = await make('Página que não responde', 'Loja', '/nunca')
  const going = api('runTest', stuck.id).catch((error: Error) => error.message)
  await vi.waitFor(async () => expect(await network().inputValue()).toBe('lenta'), 10_000)
  expect(await network().isDisabled()).toBe(true)
  await ui.waitForTimeout(500)
  await api('stopTest', stuck.id)
  expect(await going).toContain('interrompida')
  await vi.waitFor(async () => expect(await network().inputValue()).toBe('3g'))
  await api('navigate', origin)
  expect(await measure()).toBeGreaterThan(500)
  await network().selectOption('Internet normal')
  await api('setSettings', { network: '', stepWait: 6 })
  for (const { id } of [quick, slow, stuck]) await api('deleteTest', id)
}, 90_000)

it.runIf(chrome)('no Chrome, a rede vale para a página e para as chamadas dela', async () => {
  await api('setSettings', { testBrowser: 'chrome', testWindow: false, stepWait: 6 })
  const { id } = await make('Rede no Chrome', 'Demorou muito')
  await api('setSettings', { network: 'lenta' })
  expect(await run(id)).toMatchObject({ ok: true, network: 'lenta' })
  await api('setSettings', { network: '', stepWait: 3 })
  expect(await run(id)).toMatchObject({ ok: false })
  await api('setSettings', { network: 'sem-conexao' })
  expect((await run(id)).message).toContain('A condição Sem conexão está ligada.')
  await api('setSettings', { network: '', stepWait: 3, testVideo: true, retries: 1 })
  const order = await make('Pedido gravado em vídeo', 'Pedido enviado', '/pedido')
  broken = 1
  expect(await run(order.id)).toMatchObject({ ok: true, attempts: 2 })
  if (await api('hasVideoRecorder')) {
    const size = (first: boolean) => ui.evaluate(async ([test, own]) => (await (window as any).sentinel.failureVideo(test, own))?.length ?? 0, [order.id, first] as const)
    expect(await size(true)).toBeGreaterThan(0)
    expect(await size(false)).toBe(0)
  }
  await api('setSettings', { retries: 0, testVideo: false, stepWait: 6, testBrowser: 'embutido' })
  for (const item of [id, order.id]) await api('deleteTest', item)
}, 90_000)

it('a espera do ambiente vale mais que a geral, e a página que não abre diz o prazo', async () => {
  await button('Testes').click()
  await ui.locator('.register-head').getByRole('button', { name: /^Dados/ }).click()
  await button('Criar ambiente').click()
  await ui.getByLabel('Nome do ambiente').fill('Homologação')
  await ui.getByLabel('Endereço do site').fill(origin)
  await ui.getByLabel('Espera em cada passo').selectOption('10 s')
  await ui.getByLabel('Espera para abrir uma página').selectOption('15 s')
  await sentinel.uiShot('ambiente')
  await button('Salvar ambiente').click()
  await ui.getByText('Ambiente salvo.').waitFor()
  const slow = await make('Promoção', 'Promoção do dia', '/lento')
  expect((await run(slow.id)).ok).toBe(false)
  await api('setSettings', { environment: 'Homologação' })
  expect((await run(slow.id)).ok).toBe(true)
  const stuck = await make('Fora do ar', 'Loja', '/nunca')
  expect((await run(stuck.id)).message).toContain('A página não abriu em 15 segundos.')
  // Editar não perde o que o formulário não mostra.
  await api('setSettings', { environments: [{ name: 'Homologação', site: origin, api: '', color: 'azul', stepWait: 10, pageWait: 15, data: [{ name: 'CUPOM', value: 'A1', secret: false }] }] })
  await ui.reload()
  await button('Testes').click()
  await ui.locator('.register-head').getByRole('button', { name: /^Dados/ }).click()
  await button(/^Homologação/).click()
  await button('Editar ambiente').click()
  expect(await ui.getByLabel('Espera em cada passo').inputValue()).toBe('10')
  await ui.getByLabel('Espera em cada passo').selectOption({ index: 0 })
  await button('Salvar ambiente').click()
  await vi.waitFor(async () => {
    const { environments } = await api<{ environments: object[] }>('getSettings')
    expect(environments).toEqual([{ name: 'Homologação', site: origin, api: '', color: 'azul', pageWait: 15, data: [{ name: 'CUPOM', value: 'A1', secret: false }] }])
  })
  await button('Configurações').click()
  await ui.getByRole('button', { name: 'Testes', exact: true }).last().click()
  await ui.getByText('Homologação usa 15 s para abrir uma página.').waitFor()
  await ui.getByLabel('Espera em cada passo').selectOption('3 s')
  await ui.getByLabel('Repetir um teste que falhou').selectOption('2 vezes')
  await vi.waitFor(async () => expect(await api('getSettings')).toMatchObject({ stepWait: 3, retries: 2 }))
  await sentinel.uiShot('configuracoes')
  await api('setSettings', { environment: '' })
  for (const { id } of [slow, stuck]) await api('deleteTest', id)
}, 90_000)

it('um teste que passa só na repetição fica à vista na lista, no detalhe, no grupo e no relato', async () => {
  const { id } = await make('Enviar pedido', 'Pedido enviado', '/pedido')
  await make('Abrir a loja', 'Loja')
  const never = await make('Sair da conta', 'Até logo')
  broken = 1
  await button('Testes').first().click()
  await ui.locator('.register-head').getByRole('button', { name: /^Testes/ }).click()
  await button('Executar todos').click()
  await ui.locator('.test-row').getByText(/^Tentativa [23] de 3$/).first().waitFor({ timeout: 20_000 })
  await ui.locator('.batch').getByText('1 repetindo').waitFor()
  const summary = ui.getByRole('status', { name: 'Resultado da execução em grupo' })
  await summary.getByText('1 de 3 falhou: Sair da conta. 1 passou só na repetição.').waitFor({ timeout: 40_000 })
  await sentinel.uiShot('lista')
  await button('Ver o que repetiu').click()
  await button('Mostrar todos os testes').getByText('Passaram na repetição').waitFor()
  expect(await ui.locator('button[data-row]').count()).toBe(1)
  expect(await ui.locator('button[data-row]').innerText()).toContain('Passou na 2ª')
  await sentinel.openItem('Enviar pedido')
  const note = ui.getByRole('group', { name: 'Tentativas' })
  await note.getByText(/Passou na 2ª tentativa\. Na 1ª, parou no passo 2: /).waitFor()
  await sentinel.uiShot('detalhe')
  await note.getByRole('button', { name: 'Ver a tela da 1ª falha' }).click()
  await ui.locator('dialog[open]').getByRole('button', { name: 'Fechar imagem' }).click()
  await note.getByRole('button', { name: 'Relatar bug' }).click()
  await ui.getByAltText('Tela da primeira falha').first().waitFor()
  await sentinel.uiShot('relato')
  await ui.getByRole('button', { name: 'Descartar' }).first().click()
  await sentinel.runOptions()
  expect(await button(/^Como executar/).getAttribute('title')).toContain('repete 2 vezes')
  await ui.locator('.run-options').getByLabel('Rede').selectOption('Sem conexão')
  await ui.locator('.run-options').getByText('Todo teste que abre uma página vai falhar.').waitFor()
  expect(await button(/^Como executar/).innerText()).toContain('sem conexão')
  await sentinel.uiShot('como-executar')
  await ui.locator('.run-options').getByLabel('Rede').selectOption('Internet normal')
  await ui.keyboard.press('Escape')
  const { lastRun } = (await api<{ id: number; lastRun: Run }[]>('listTests')).find((test) => test.id === never.id)!
  expect(lastRun).toMatchObject({ ok: false, attempts: 3 })
  expect((await api<Record<number, unknown[]>>('testHistory'))[id]).toHaveLength(1)
  expect(sentinel.errors).toEqual([])
}, 90_000)
