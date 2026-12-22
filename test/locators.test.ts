import { chromium, type Browser, type Page } from 'playwright-core'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { launchOptions } from './chrome'
import { LOCATE, SNAPSHOT } from '../src/main/driver-scripts'
import type { PageSnapshot } from '../src/main/driver'
import { describeLocator, parseLocator } from '../src/shared/locators'
import { reuseMethods, type Method } from '../src/shared/methods'
import { toPlaywright, type LeafStep, type Step } from '../src/shared/steps'

let browser: Browser
let page: Page

beforeAll(async () => {
  browser = await chromium.launch(launchOptions)
  page = await browser.newPage()
})
afterAll(() => browser?.close())

const read = async (html: string) => {
  await page.setContent(html)
  const { elements } = await page.evaluate<PageSnapshot>(SNAPSHOT)
  return elements
}
/** O que o código exportado acha, pelo próprio Playwright. */
const exported = (selectors: string[]) => {
  const code = toPlaywright({ feature: 'F', name: 'C', viewport: null, steps: [{ action: 'clicar', target: { label: 'x', selectors } }] })
  const expression = /await (page\..*)\.click\(\)/.exec(code)![1]!
  return { expression, found: new Function('page', `return ${expression}`)(page) as ReturnType<Page['locator']> }
}

it('prefere papel e nome, e o código exportado usa getByRole', async () => {
  const [button] = await read('<button id="x1">Entrar <svg aria-hidden="true"></svg></button>')
  expect(button!.selectors[0]).toBe('papel=button|Entrar')
  expect(exported(button!.selectors).expression).toBe('page.getByRole("button", { name: "Entrar", exact: true })')
})

it('acha pelo Playwright o mesmo elemento que o motor acha, em páginas variadas', async () => {
  const html = `
    <style>.i::before{content:"Novo "} .up{text-transform:uppercase}</style>
    <form aria-label="Acesso"><label>E-mail <input type="email"></label><label for="s">Senha</label><input id="s" type="password">
    <label>Perfil <select><option>Cliente</option><option>Gerente</option></select></label>
    <label><input type="checkbox"> Aceito os <b>termos</b></label><label>Nascimento <input type="date"></label>
    <input placeholder="Buscar" type="search"><input type="number" title="Quantidade"><input type="submit"></form>
    <a href="/a"><img alt="Início" src="x"></a><a href="/b" class="up">Meus pedidos</a><button class="i">item</button>
    <button aria-label="Fechar">x</button><span id="t1">Remover</span><button aria-labelledby="t1">y</button>
    <div role="tab" tabindex="0">Dados<span hidden> ocultos</span></div><button><div>Duas</div><div>linhas</div></button>
    <textarea aria-label="Observações"></textarea><div role="switch" title="Modo noturno" tabindex="0"></div>`
  const elements = await read(html)
  expect(elements.length).toBeGreaterThan(15)
  for (const { label, selectors } of elements) {
    expect(parseLocator(selectors[0]!).by, `${label}: ${selectors[0]}`).not.toBe('css')
    // O formato antigo de texto fica só como último recurso do motor.
    for (const selector of selectors.filter((item) => !/^texto=\w/.test(item))) {
      const { found, expression } = exported([selector])
      expect(await found.count(), expression).toBe(1)
      await page.evaluate(LOCATE([selector]))
      expect(await found.evaluate((el) => el === (window as unknown as { __sentinelTarget: Element }).__sentinelTarget), expression).toBe(true)
    }
  }
})

it('troca ou completa um nome que se repete até ele achar um só elemento', async () => {
  const elements = await read(`
    <ul><li id="linha-a">Caneta <button>Excluir</button></li><li id="linha-b">Lápis <button>Excluir</button></li></ul>
    <button>Salvar</button><button data-testid="salvar-rascunho">Salvar</button>
    <p>Pagar</p><button aria-label="Pagar" title="Pagar agora"></button>`)
  const firsts = elements.map(({ selectors }) => selectors[0])
  expect(firsts).toEqual([
    'dentro=#linha-a >> papel=button|Excluir',
    'dentro=#linha-b >> papel=button|Excluir',
    'html > body > button:nth-of-type(1)',
    '[data-testid="salvar-rascunho"]',
    'papel=button|Pagar',
  ])
  expect(exported([firsts[1]!]).expression).toBe('page.locator("#linha-b").getByRole("button", { name: "Excluir", exact: true })')
  expect(exported([firsts[3]!]).expression).toBe('page.getByTestId("salvar-rascunho")')
  for (const { selectors } of elements) expect(await exported(selectors).found.count()).toBe(1)
})

it('descreve como o elemento é achado e diz quando é frágil', () => {
  expect(describeLocator('papel=textbox|Cupom')).toEqual({ how: 'Tipo e nome', detail: 'campo de texto "Cupom"', fragile: false })
  expect(describeLocator('dentro=#a >> papel=button|Excluir')).toEqual({ how: 'Tipo e nome, em uma parte da página', detail: 'botão "Excluir" em #a', fragile: false })
  expect(describeLocator('main > button:nth-of-type(2)')).toMatchObject({ how: 'Posição na página', fragile: true })
  expect(describeLocator('texto=button|Entrar')).toMatchObject({ how: 'Texto', detail: '"Entrar"' })
})

it('um método antigo ainda reconhece os mesmos passos em uma gravação nova', () => {
  const login: Method = { name: 'Entrar', params: ['usuário'], steps: [
    { action: 'preencher', target: { label: 'E-mail', selectors: ['#email'] }, value: '<usuário>' },
    { action: 'clicar', target: { label: 'Entrar', selectors: ['#entrar', 'texto=button|Entrar'] } },
  ] }
  const recorded: LeafStep[] = [
    { action: 'preencher', target: { label: 'E-mail', selectors: ['papel=textbox|E-mail', '#email'] }, value: 'ana' },
    { action: 'clicar', target: { label: 'Entrar', selectors: ['papel=button|Entrar', '#entrar'] } },
  ]
  const reused: Step[] = reuseMethods(recorded, [login])
  expect(reused).toEqual([{ action: 'usar', method: 'Entrar', values: { usuário: 'ana' } }])
})
