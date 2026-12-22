import { chromium, type Browser, type Page } from 'playwright-core'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { launchOptions } from './chrome'
import { COMPONENTS } from './components'
import { FIND_DEFECT, HAS_TEXT, LOCATE, PAGE_ELEMENTS, PREPARE_FILL, SNAPSHOT, TARGET_HAS } from '../src/main/driver-scripts'
import type { PageSnapshot } from '../src/main/driver'
import { PICK } from '../src/main/recorder-script'
import { parseLocator } from '../src/shared/locators'
import { toPlaywright } from '../src/shared/steps'

let browser: Browser
let page: Page
beforeAll(async () => {
  browser = await chromium.launch(launchOptions)
  page = await browser.newPage()
  await page.setContent(COMPONENTS)
})
afterAll(() => browser?.close())

const exported = (selector: string) => {
  const code = toPlaywright({ feature: 'F', name: 'C', viewport: null, steps: [{ action: 'clicar', target: { label: 'x', selectors: [selector] } }] })
  const expression = /await (page\..*)\.click\(\)/.exec(code)![1]!
  return { expression, found: new Function('page', `return ${expression}`)(page) as ReturnType<Page['locator']> }
}
const located = (selectors: string[]) => page.evaluate<{ state: string; count?: number }>(LOCATE(selectors))
const read = () => page.evaluate<PageSnapshot>(SNAPSHOT)

it('lê o que está dentro dos componentes, e cada forma de achar vale também no Playwright', async () => {
  const { elements, text } = await read()
  expect(elements.map(({ label }) => label)).toEqual(['Nome', 'Senha', 'Código', 'Perfil', 'Nota', 'Cidade', 'Bairro', 'Salvar cadastro', 'Excluir', 'Excluir'])
  expect(text).toMatch(/Cadastro\s+Nome/)
  const saved = await page.evaluate<{ name: string }[]>(PAGE_ELEMENTS)
  expect(saved.map(({ name }) => name)).toContain('Cidade')
  for (const { label, selectors } of elements) {
    for (const selector of selectors.filter((item) => !/^texto=\w/.test(item))) {
      const { found, expression } = exported(selector)
      expect(await found.count(), `${label}: ${expression}`).toBe(1)
      expect(await located([selector]), `${label}: ${selector}`).toMatchObject({ state: 'pronto' })
      expect(await found.evaluate((el) => el === (window as unknown as { __sentinelTarget: Element }).__sentinelTarget), expression).toBe(true)
    }
  }
  expect(elements.find(({ label }) => label === 'Nome')!.selectors[0]).toBe('papel=textbox|Nome')
})

it('dois componentes iguais são separados pela posição, que passa pela borda do componente', async () => {
  const [first, second] = (await read()).elements.filter(({ label }) => label === 'Excluir')
  expect(first!.selectors).toEqual(['html > body > x-linha:nth-of-type(1) > div > button'])
  expect(second!.selectors).toEqual(['html > body > x-linha:nth-of-type(2) > div > button'])
  expect(parseLocator(first!.selectors[0]!).by).toBe('css')
  expect(await located(['papel=button|Excluir'])).toMatchObject({ state: 'repetido', count: 2 })
})

it('caminhos escritos à mão acham o mesmo que o Playwright', async () => {
  for (const css of ['x-form button', 'x-botao > button', '#nome input', 'x-form > section > input', 'x-linha div > button', 'input[aria-label="Cidade"]', 'section input + input', 'x-form > button', 'h1, x-botao button']) {
    const count = await page.locator(css).count()
    const ours = await located([css])
    if (count === 1) expect(ours, css).toMatchObject({ state: 'pronto' })
    else if (count) expect(ours, css).toMatchObject({ state: 'repetido', count })
    else expect(ours, css).toMatchObject({ state: 'ausente' })
  }
})

it('confere texto, preenche e localiza defeito dentro do componente', async () => {
  expect(await page.evaluate(HAS_TEXT('salvar cadastro'))).toBe(true)
  expect(await page.evaluate(HAS_TEXT('label{display'))).toBe(false)
  await located(['papel=textbox|Nota'])
  for (const text of ['primeira', 'segunda']) {
    expect(await page.evaluate(PREPARE_FILL(text))).toBe('digitar')
    await page.keyboard.insertText(text)
  }
  expect(await page.evaluate(TARGET_HAS('segunda'))).toBe(true)
  expect(await page.evaluate(TARGET_HAS('primeira'))).toBe(false)
  expect(await page.evaluate(FIND_DEFECT('Salvar cadastro'))).toMatchObject({ tag: expect.stringMatching(/^(slot|button|x-botao)$/) })
})

it('escolhe um elemento de componente aberto, e recusa o de um fechado', async () => {
  const pick = (root: string) => page.evaluate(`(${PICK}).call(${root})`)
  expect(await pick(`document.querySelector('x-form').shadowRoot.querySelector('select')`)).toMatchObject({ target: { selectors: expect.arrayContaining(['papel=combobox|Perfil']) } })
  expect(await pick(`(() => { const host = document.createElement('div'); document.body.append(host); const root = host.attachShadow({ mode: 'closed' }); root.innerHTML = '<b>x</b>'; return root.firstChild })()`)).toBe('sombra')
})
