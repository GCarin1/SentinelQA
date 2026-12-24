import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TAGS_CODE, TAGS_FILE } from '../src/shared/analytics'
import { toPlaywright, type Step, type TestCase } from '../src/shared/steps'
import type { Draft } from '../src/shared/types'
import { TestApp } from './app'
import { chrome } from './chrome'
import { FakeAndroid } from './fake-android'

process.env['SENTINELQA_CHROME'] ??= chrome ?? ''
/** Uma loja que envia as tags ao servidor de tags próprio, como o GA4 envia. */
const PAGE = `<!doctype html><html lang="pt-BR"><title>Loja</title><link rel="icon" href="data:,"><body><h1>Loja</h1>
<button id="comprar">Comprar</button><button id="caiu">Sem rede</button><p id="fim"></p>
<script>
  const base = '/g/collect?v=2&tid=G-LOJA123&gcs=G110&dl=' + encodeURIComponent(location.href) + '&dt=Loja'
  navigator.sendBeacon(base + '&en=page_view')
  comprar.onclick = () => {
    fim.textContent = 'Pedido feito'
    setTimeout(() => navigator.sendBeacon(base, 'en=begin_checkout&cu=BRL&epn.value=89.9\\r\\nen=purchase&cu=BRL&epn.value=89.90&ep.transaction_id=T' + Date.now() + '&pr1=idSKU1~nmCaneta~pr89.90~qt1'), 1500)
  }
  caiu.onclick = () => fetch('http://127.0.0.1:1' + base + '&en=perdido', { method: 'POST' }).catch(() => {})
</script>`
const server: Server = createServer((request, response) => {
  if (request.url!.startsWith('/g/collect')) return void request.resume().on('end', () => response.writeHead(204).end())
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE)
})
const phone = new FakeAndroid()
const sentinel = new TestApp('return {}')
const temp = mkdtempSync(join(tmpdir(), 'sentinel-tags-'))
let origin = ''
let ui: TestApp['ui']
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const api = <T>(name: string, ...args: unknown[]) => ui.evaluate(([key, list]) => (window as any).sentinel[key as string](...(list as unknown[])), [name, args] as const) as Promise<T>
const until = (check: () => unknown) => vi.waitFor(check, { timeout: 12_000, interval: 100 })
const detail = (name: string) => ui.getByRole('region', { name: `Evento ${name}`, exact: true })
const site = <T>(code: string) => sentinel.app.evaluate(({ webContents }, [url, script]) => webContents.getAllWebContents().find((item) => item.getURL().startsWith(url!))!.executeJavaScript(script!, true), [origin, code]) as Promise<T>
const purchase = (value: string): Step => ({ action: 'ver-evento', event: 'purchase', params: [{ path: 'currency', value: 'BRL' }, { path: 'value', value }, { path: 'transaction_id', value: '*' }, { path: 'items[0].item_name', value: 'Caneta' }] })
const buy = (value: string): Step[] => [{ action: 'abrir', url: `${origin}/` }, { action: 'clicar', target: { label: 'Comprar', selectors: ['#comprar'] } }, purchase(value)]
const create = (name: string, steps: Step[]) => api<TestCase>('saveTest', { id: null, feature: 'Loja', name, folder: '', tags: [], covers: [], examples: null, steps })

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  phone.full = true
  await phone.start()
  phone.plug()
  vi.stubEnv('SENTINELQA_ADB', phone.adb)
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  vi.unstubAllEnvs()
  await sentinel.app?.close()
  phone.stop()
  server.close()
  rmSync(temp, { recursive: true, force: true })
}, 20_000)

it('na web, mostra cada evento com os valores e o consentimento', async () => {
  await api('navigate', `${origin}/`)
  await button(/^Tags/).click()
  await button('page_view').click()
  await detail('page_view').getByText('Consentimento: anúncios permitido, análise negado.').waitFor()
  await site('comprar.click()')
  await button('purchase').click()
  await detail('purchase').getByText('items[0].item_name').waitFor()
  await detail('purchase').getByText('Caneta', { exact: true }).waitFor()
  expect(await detail('purchase').getByLabel('page_location').isChecked()).toBe(false)
  expect(await detail('purchase').getByLabel('currency').isChecked()).toBe(true)
  await sentinel.uiShot('tags-web')
  await site('caiu.click()')
  await button('perdido').click()
  await detail('perdido').getByText(/não chegou ao servidor/).waitFor()
}, 40_000)

it('cria o teste com os valores marcados e relata um evento que faltou', async () => {
  await button('purchase').click()
  await detail('purchase').getByLabel('items[0].item_id').click()
  const saved = await (async () => {
    await detail('purchase').getByRole('button', { name: 'Criar teste' }).click()
    await until(async () => expect((await api<TestCase[]>('listTests')).length).toBe(1))
    return (await api<TestCase[]>('listTests'))[0]!
  })()
  expect(saved.name).toBe('Evento purchase em /')
  expect(saved.steps).toEqual([
    { action: 'abrir', url: `${origin}/` },
    { action: 'ver-evento', event: 'purchase', params: [{ path: 'currency', value: 'BRL' }, { path: 'value', value: '89.90' }, { path: 'transaction_id', value: '*' }, { path: 'items[0].item_name', value: 'Caneta' }, { path: 'items[0].price', value: '89.90' }, { path: 'items[0].quantity', value: '1' }] },
  ])
  await button('Navegador').click()
  await button(/^Tags/).click()
  await ui.getByLabel('Buscar eventos').fill('refund')
  await ui.getByText('O evento refund não foi enviado.').waitFor()
  await button('Relatar a falta').click()
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
  await until(async () => expect(await ui.getByRole('textbox', { name: 'Título', exact: true }).inputValue()).toBe('Evento refund não é enviado'))
  await sentinel.uiShot('tags-relato')
  await button('Descartar relato').click()
  await api('setSettings', { bugTemplate: { severity: 'alta', sections: [], title: '' } })
  const draft = await api<Draft>('reportTag', 'site', 'purchase', 3)
  expect(draft.severity).toBe('alta')
  expect(draft.description).toContain('- `currency`: BRL')
}, 40_000)

it('na gravação, o evento entra como passo', async () => {
  await ui.getByLabel('Buscar eventos').fill('')
  await button('Gravar teste').click()
  await site('comprar.click()')
  await until(async () => expect(await button('purchase').count()).toBeGreaterThan(1))
  await button('purchase').first().click()
  await detail('purchase').getByRole('button', { name: 'Conferir na gravação' }).click()
  await ui.getByRole('complementary', { name: 'Gravação', exact: true }).getByText(/o evento do Analytics "purchase" é enviado com/).waitFor()
  await button('Descartar').click()
  await button('Descartar gravação').click()
}, 40_000)

it.each(['embutido', 'chrome'])('o teste espera o evento, que sai depois da ação, e diz o valor errado: %s', async (testBrowser) => {
  await api('setSettings', { testBrowser, testWindow: false })
  const right = await create(`Compra certa ${testBrowser}`, buy('89.9'))
  const wrong = await create(`Compra errada ${testBrowser}`, buy('10'))
  const run = async ({ id }: TestCase) => (await api<TestCase>('runTest', id)).lastRun!
  expect((await run(right)).message).toBeNull()
  const failed = await run(wrong)
  expect(failed).toMatchObject({ ok: false, failedStep: 2 })
  expect(failed.message).toContain('O evento "purchase" foi enviado com value "89.90", e o esperado era "10".')
}, 90_000)

it('no aplicativo, lê o que o Firebase anota e só do aplicativo escolhido', async () => {
  await button('Aplicativo').click()
  await button('exemplo.loja').click()
  await sentinel.menu('Analisar', 'Ver tags do Analytics')
  const panel = ui.getByRole('complementary', { name: 'Tags do Analytics', exact: true })
  phone.tag('antigo', 'a=1')
  await new Promise((done) => setTimeout(done, 50))
  await panel.getByRole('button', { name: 'Começar a ler' }).click()
  await panel.getByText('Lendo os eventos').waitFor()
  expect(phone.verbose).toBe(true)
  phone.tag('add_to_cart', 'ga_event_origin(_o)=app, currency=BRL, value=89.9, items=[Bundle[{item_name=Caneta}]]')
  phone.tag('de_outro', 'a=1', 9999)
  await panel.getByRole('button', { name: 'add_to_cart' }).waitFor()
  await sentinel.uiShot('tags-aplicativo')
  expect(await panel.getByRole('row').count()).toBe(1)
  await panel.getByRole('button', { name: 'add_to_cart' }).click()
  await detail('add_to_cart').getByText('items[0].item_name').waitFor()
  await sentinel.uiShot('tags-aplicativo-detalhe')
  await button('Relatar evento').click()
  await until(async () => expect(await ui.getByRole('textbox', { name: 'Título', exact: true }).inputValue()).toBe('Evento add_to_cart com valor errado'))
  await button('Descartar relato').click()
  // O relato ocupa o lugar do painel, que volta na lista.
  await panel.getByRole('button', { name: 'Terminar' }).click()
  await until(() => expect(phone.verbose).toBe(false))
}, 40_000)

it('o teste de aplicativo confere o evento, sem valer o de uma execução anterior', async () => {
  const app = await create('Carrinho no aplicativo', [{ action: 'abrir-app', app: 'exemplo.loja' }, { action: 'ver-evento', event: 'add_to_cart', params: [{ path: 'value', value: '89.90' }] }])
  const sending = setInterval(() => phone.verbose && phone.tag('add_to_cart', 'value=89.9'), 700)
  expect((await api<TestCase>('runTest', app.id)).lastRun!.message).toBeNull()
  clearInterval(sending)
  // O registro detalhado do celular só fica ligado durante o teste.
  await until(() => expect(phone.verbose).toBe(false))
  await new Promise((done) => setTimeout(done, 100))
  expect((await api<TestCase>('runTest', app.id)).lastRun!.message).toContain('O evento "add_to_cart" não foi enviado.')
}, 60_000)

it('o código exportado confere o evento no Playwright', async () => {
  symlinkSync(resolve('node_modules'), join(temp, 'node_modules'), 'junction')
  writeFileSync(join(temp, 'package.json'), '{"type":"module"}')
  writeFileSync(join(temp, TAGS_FILE), TAGS_CODE)
  for (const [name, value] of [['certa', '89.9'], ['errada', '10']] as const)
    writeFileSync(join(temp, `${name}.spec.ts`), toPlaywright({ feature: 'Loja', name, viewport: null, steps: buy(value) } as unknown as TestCase))
  writeFileSync(join(temp, 'playwright.config.ts'), `export default { use: { launchOptions: ${JSON.stringify(chrome ? { executablePath: chrome } : { channel: 'chrome' })} } }\n`)
  const node = (args: string[]) =>
    new Promise<string>((done) => {
      const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(CI$|NODE_OPTIONS$|VITEST|FORCE_COLOR)/.test(name))) as Record<string, string>
      execFile(process.execPath, args, { cwd: temp, env, timeout: 90_000 }, (_error, stdout, stderr) => done(`${stdout}\n${stderr}`))
    })
  expect((await node([resolve('node_modules/typescript/bin/tsc'), '--noEmit', '--strict', '--target', 'es2023', '--module', 'preserve', '--types', 'node', TAGS_FILE, 'certa.spec.ts'])).trim()).toBe('')
  const output = await node([resolve('node_modules/@playwright/test/cli.js'), 'test', '--reporter=line', '--workers=2'])
  expect(output).toContain('1 passed')
  expect(output).toContain('1 failed')
  expect(output).toContain('foi enviado com value')
  expect(sentinel.errors).toEqual([])
}, 120_000)
