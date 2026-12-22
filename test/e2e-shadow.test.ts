import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import type { TestCase } from '../src/shared/steps'
import { TestApp } from './app'
import { COMPONENTS } from './components'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const sentinel = new TestApp('return {}')
let server: Server
let origin: string
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const inSite = <T>(code: string): Promise<T> =>
  sentinel.app.evaluate(({ webContents }, [script, host]) => webContents.getAllWebContents().find((wc) => wc.getURL().startsWith(host!))!.executeJavaScript(script!), [code, origin])
const input = (...events: object[]) =>
  sentinel.app.evaluate(
    ({ webContents }, [list, host]) => {
      const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith(host as string))!
      wc.focus()
      for (const event of list as object[]) wc.sendInputEvent(event as never)
    },
    [events, origin] as const,
  )
/** Clique de verdade no centro do elemento, achado por uma expressão que entra nos componentes. */
async function click(element: string) {
  const at = await inSite<{ x: number; y: number }>(`(() => { const r = ${element}.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
  const press = { button: 'left', clickCount: 1, ...at }
  await input({ type: 'mouseMove', ...at }, { type: 'mouseDown', ...press }, { type: 'mouseUp', ...press })
}
const type = (text: string) => input(...[...text].map((keyCode) => ({ type: 'char', keyCode })))
const press = (keyCode: string) => input({ type: 'keyDown', keyCode }, { type: 'keyUp', keyCode })
const lines = () => ui.locator('.record .steps li').allInnerTexts()
const expectLast = (last: string) => vi.waitFor(async () => expect((await lines()).at(-1)).toBe(last), 4000)
const field = (id: string) => `document.getElementById('${id}').shadowRoot.querySelector('input')`
const form = (css: string) => `document.querySelector('x-form').shadowRoot.querySelector('${css}')`

beforeAll(async () => {
  server = createServer((_request, response) => response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(COMPONENTS))
  await new Promise<void>((resolve) => server.listen(0, resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.close()
}, 20_000)

it('grava o que a pessoa faz dentro dos componentes', async () => {
  await ui.getByLabel('Endereço').fill(`${origin}/`)
  await ui.getByLabel('Endereço').press('Enter')
  await vi.waitFor(async () => expect(await inSite('document.title')).toBe('Componentes'))
  await button('Gravar teste').click()
  await expectLast(`Dado que abro "${origin}/"`)
  await click(field('nome'))
  await type('Ana')
  await expectLast('Quando preencho "Nome" com "Ana"')
  await click(field('senha'))
  await type('s3nh4')
  await expectLast('E preencho "Senha" com a senha de teste')
  // A escolha em uma lista não sai do componente, e só a escuta dentro dele a percebe.
  await inSite(`${form('select')}.focus()`)
  await press('Down')
  await expectLast('E seleciono "Gerente" em "Perfil"')
  // Dois campos do mesmo componente.
  await click(form('[aria-label=Cidade]'))
  await type('Santos')
  await click(form('[aria-label=Bairro]'))
  await type('Centro')
  await expectLast('E preencho "Bairro" com "Centro"')
  await click(`document.querySelectorAll('x-linha')[1].shadowRoot.querySelector('button')`)
  await expectLast('E clico em "Excluir"')
  await click(form('x-botao'))
  await expectLast('E clico em "Salvar cadastro"')
  await button('Verificar elemento').click()
  await button('Clique no resultado').waitFor()
  await click(form('#saida'))
  await expectLast('Então vejo o texto "Salvo Ana 5 Gerente Santos Centro"')
  expect(await ui.getByText('shadow DOM').count()).toBe(0)
})

it('avisa quando o componente é fechado, sem inventar um preenchimento', async () => {
  const before = await lines()
  await click(`document.querySelector('x-fechado')`)
  await ui.getByText('O clique foi gravado no centro dele').waitFor()
  await button('Desfazer').click()
  await vi.waitFor(async () => expect(await lines()).toEqual(before))
  await type('x')
  await ui.getByText('o que foi preenchido nele não foi gravado').waitFor()
  expect(await lines()).toEqual(before)
  await sentinel.shot('componentes')
})

it('o teste gravado passa no navegador embutido e no Chrome', async () => {
  await ui.getByLabel('Funcionalidade').fill('Cadastro')
  await ui.getByLabel('Cenário').fill('Salvar com componentes')
  await button('Salvar teste').click()
  const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
  await vi.waitFor(async () => expect(await api<TestCase[]>('listTests')).toHaveLength(1), 5000)
  const [{ id, steps }] = (await api<TestCase[]>('listTests')) as [TestCase]
  expect(JSON.stringify(steps)).toContain('html > body > x-linha:nth-of-type(2) > div > button')
  for (const testBrowser of ['embutido', 'chrome']) {
    await api('setSettings', { testBrowser, testWindow: false })
    expect((await api<TestCase>('runTest', id)).lastRun, testBrowser).toMatchObject({ ok: true })
  }
}, 60_000)
