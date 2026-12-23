import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { spotsOf } from '../src/shared/problems'
import type { Step, TestCase } from '../src/shared/steps'
import type { Bug } from '../src/shared/types'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'
vi.setConfig({ testTimeout: 60_000 })

/** Imagens sem texto na loja. Um elemento novo é acrescentar mais uma. */
let images = 1
const picture = (name: string) => `<img src="/${name}.png" width="20" height="20">`
const html = (body: string) => `<!doctype html><html lang="pt-BR"><title>Loja</title><body>${body}`
const PAGES: Record<string, () => string> = {
  '/loja': () => html(`<main><h1>Carrinho</h1>${Array.from({ length: images }, (_, index) => picture(`foto${index}`)).join('')}
<div id="cartao"><p style="color:#aaa;background:#fff">Texto fraco</p></div>
<div id="limpo"><p>Frete grátis</p></div></main>`),
  '/limpa': () => html('<main><h1>Tudo certo</h1><p>Nada a corrigir</p></main>'),
  '/axe': () => html(`<main><h1>Outra</h1><button id="ver" type="button">Ver</button><p id="saida"></p></main><script>
window.axe = { dono: 'da página' }
const meu = window.axe
ver.onclick = () => (saida.textContent = window.axe === meu ? 'continua igual' : 'trocado')
</script>`),
  '/restrita': () => html(`<main><h1>Restrita</h1>${picture('r')}</main>`),
}

let server: Server
let origin = ''
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']

const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const find = async (name: string) => (await api<TestCase[]>('listTests')).find((item) => item.name === name)!
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const dialog = () => ui.getByRole('dialog')
const region = () => ui.getByRole('region', { name: 'Problemas de acessibilidade', exact: true })
const toTests = async () => {
  await button('Testes').click()
  await ui.getByRole('group', { name: 'Partes do projeto' }).getByRole('button', { name: /^Testes/ }).click()
}
const show = async (name: string) => {
  await toTests()
  await sentinel.openItem(name)
}
/** Executa pela tela e devolve o resultado novo. */
async function run(name: string): Promise<NonNullable<TestCase['lastRun']>> {
  const before = (await find(name)).lastRun?.startedAt
  await show(name)
  await button('Executar').first().click()
  await vi.waitFor(async () => expect((await find(name)).lastRun?.startedAt).not.toBe(before), 25_000)
  await region().waitFor()
  return (await find(name)).lastRun!
}
const open = (path: string): Step => ({ action: 'abrir', url: `${origin}${path}` })
const check = (impact: 'critico' | 'serio' | 'leve' = 'serio'): Step => ({ action: 'ver-acessibilidade', level: 'AA', impact })
const create = (name: string, steps: Step[]) => api<TestCase>('saveTest', { id: null, feature: 'Loja', name, folder: '', tags: [], covers: [], examples: null, steps })
const pairs = (last: NonNullable<TestCase['lastRun']>) => (last.problems ?? []).flatMap((problem) => spotsOf(problem).map(({ place }) => `${problem.state} ${problem.rule} ${place}`)).sort()
/** O título que o verificador deu a uma regra nesta execução. */
const titleOf = (last: NonNullable<TestCase['lastRun']>, rule: string) => last.problems!.find((problem) => problem.rule === rule)!.title

const element = (id: string, name: string, selector: string) => ({ id, name, kind: '', selectors: [selector], status: null, checkedAt: null })

beforeAll(async () => {
  server = createServer((request, response) => {
    const path = new URL(request.url!, 'http://x').pathname
    const page = PAGES[path]
    if (!page) return void response.writeHead(404).end()
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      ...(path === '/restrita' ? { 'Content-Security-Policy': "default-src 'none'; script-src 'none'" } : {}),
    })
    response.end(page())
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const store = new Store(join(sentinel.dir, 'dados'))
  store.saveSiteScreen({ id: 'tela-loja', name: 'Loja', url: '/loja', elements: [element('el-cartao', 'Cartão de preço', '#cartao')] })
  store.addMethod({ name: 'Conferir a tela', params: [], steps: [{ action: 'ver-acessibilidade', level: 'AA', impact: 'serio' }] })
  store.saveSettings({ testBrowser: 'chrome', testWindow: false })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(async () => {
  sentinel.explainFailure()
  images = 1
  await ui.reload()
  await ui.getByText('SentinelQA', { exact: true }).waitFor()
})
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('o mesmo teste acha os mesmos problemas no navegador embutido e no Chrome', async () => {
  await create('Nos dois navegadores', [open('/loja'), check('leve')])
  const found: Record<string, string[]> = {}
  for (const testBrowser of ['chrome', 'embutido']) {
    await api('setSettings', { testBrowser })
    const last = await run('Nos dois navegadores')
    expect(last).toMatchObject({ ok: false, browser: testBrowser, failedStep: 1 })
    found[testBrowser] = pairs(last)
  }
  await api('setSettings', { testBrowser: 'chrome' })
  expect(found['chrome']!.map((item) => item.split(' ')[1])).toEqual(expect.arrayContaining(['image-alt', 'color-contrast']))
  expect(found['embutido']).toEqual(found['chrome'])
  expect(sentinel.errors).toEqual([])
}, 90_000)

it('o construtor cria o passo para a página e para um elemento de uma tela', async () => {
  await toTests()
  await sentinel.menu('Criar teste', 'Montar passos')
  const builder = ui.getByRole('form', { name: 'Construtor de teste' })
  await builder.waitFor()
  const field = (name: string) => ui.getByRole('textbox', { name, exact: true }).or(ui.getByRole('combobox', { name, exact: true }))
  const opened = () => ui.getByRole('list', { name: 'Passos' }).locator(':scope > li').filter({ has: ui.locator('button[aria-expanded="true"]') })
  await field('Cenário').fill('Montado na tela')
  await field('Funcionalidade').fill('Loja')
  await sentinel.addStep('Mais', 'Abrir outro endereço')
  await opened().getByRole('textbox').fill(`${origin}/loja`)
  await sentinel.addStep('Mais', 'Conferir a acessibilidade da página')
  await field('Nível da WCAG').selectOption('A')
  await field('Falha a partir de').selectOption({ label: 'Crítico' })
  await ui.getByRole('group', { name: /^Acrescentar/ }).getByRole('button', { name: 'Ação', exact: true }).click()
  await field('Tela').selectOption({ label: 'Loja' })
  await field('Elemento').selectOption({ label: 'Cartão de preço' })
  await field('O que fazer').selectOption({ label: 'Conferir a acessibilidade' })
  await button('Salvar e executar').click()
  await vi.waitFor(async () => expect((await find('Montado na tela'))?.lastRun).toBeTruthy(), 25_000)

  const saved = await find('Montado na tela')
  expect(saved.steps.slice(1)).toMatchObject([
    { action: 'ver-acessibilidade', level: 'A', impact: 'critico' },
    { action: 'ver-acessibilidade', level: 'AA', impact: 'serio', target: { element: 'el-cartao' } },
  ])
  // A primeira conferência falha, e a do elemento nem chega a rodar.
  expect(saved.lastRun).toMatchObject({ ok: false, failedStep: 1 })
  await region().getByRole('heading', { name: /Fazem o teste falhar/ }).waitFor()
  expect(await ui.getByText('O que fazer com esta falha').count()).toBe(0)
  expect(sentinel.errors).toEqual([])
})

it('aceitar exige motivo e nome, não muda o resultado antigo, e um elemento novo volta a derrubar', async () => {
  await create('Aceita o problema', [open('/loja'), check()])
  const first = await run('Aceita o problema')
  expect(first.ok).toBe(false)
  const [image, contrast] = [titleOf(first, 'image-alt'), titleOf(first, 'color-contrast')]

  const accept = async (title: string) => {
    const item = region().locator('details.pb', { hasText: title }).first()
    if (!(await item.evaluate((el) => (el as HTMLDetailsElement).open))) await item.locator('> summary').click()
    await button(`Aceitar este problema: ${title}`).click()
    await dialog().getByRole('heading', { name: 'Aceitar este problema?' }).waitFor()
  }
  const reason = () => dialog().getByRole('textbox', { name: 'Motivo (obrigatório)' })
  const who = () => dialog().getByRole('textbox', { name: 'Quem aceita' })
  const until = () => dialog().getByLabel('Vale até (opcional)')
  const confirm = () => dialog().getByRole('button', { name: 'Aceitar problema' }).click()

  await accept(image)
  expect(await reason().evaluate((el) => el === document.activeElement)).toBe(true)
  await confirm()
  await dialog().getByText('Escreva o motivo.').waitFor()
  await reason().fill('Imagem só decorativa')
  await who().fill('')
  await confirm()
  await dialog().getByText('Informe quem aceita.').waitFor()
  await who().fill('Ana')
  await until().fill('2020-01-01')
  await confirm()
  await dialog().getByText(/A validade já passou/).waitFor()
  await until().fill('2099-12-31')
  await confirm()
  await dialog().waitFor({ state: 'hidden' })

  // O resultado que já existia continua o mesmo.
  expect((await find('Aceita o problema')).lastRun).toEqual(first)
  await region().getByText('Aceito depois desta execução.', { exact: false }).waitFor()
  await accept(contrast)
  await reason().fill('Cor da marca')
  await who().fill('Ana')
  await confirm()
  await dialog().waitFor({ state: 'hidden' })

  const second = await run('Aceita o problema')
  expect(second).toMatchObject({ ok: true })
  expect(second.problems!.filter(({ state }) => state === 'aceito')).toHaveLength(2)
  for (const text of ['"Imagem só decorativa"', 'Aceito por Ana em', 'vale até 31/12/2099', '"Cor da marca"']) await region().getByText(text, { exact: false }).first().waitFor()

  images = 2
  const third = await run('Aceita o problema')
  expect(third).toMatchObject({ ok: false })
  expect(pairs(third).filter((item) => item.startsWith('falha'))).toEqual([expect.stringContaining('foto1')])
  expect(pairs(third).filter((item) => item.startsWith('aceito image-alt'))).toEqual([expect.stringContaining('foto0')])

  images = 1
  await run('Aceita o problema')
  await button(`Deixar de aceitar: ${image}`).click()
  await dialog().getByRole('button', { name: 'Cancelar' }).click()
  await dialog().waitFor({ state: 'hidden' })
  expect(JSON.stringify((await find('Aceita o problema')).steps)).toContain('Imagem só decorativa')
  await button(`Deixar de aceitar: ${image}`).click()
  await dialog().getByRole('button', { name: 'Deixar de aceitar' }).click()
  await vi.waitFor(async () => expect(JSON.stringify((await find('Aceita o problema')).steps)).not.toContain('Imagem só decorativa'))
  expect((await run('Aceita o problema')).ok).toBe(false)
  expect(sentinel.errors).toEqual([])
}, 120_000)

it('aceitar um problema de um passo dentro de um fluxo vale no fluxo', async () => {
  const steps: Step[] = [open('/loja'), { action: 'usar', method: 'Conferir a tela', values: {} }]
  await create('Fluxo um', steps)
  await create('Fluxo dois', steps)
  const first = await run('Fluxo um')
  expect(first).toMatchObject({ ok: false, failedStep: 1 })
  expect(await ui.getByText('O que fazer com esta falha').count()).toBe(0)
  for (const { title } of first.problems!.filter(({ state }) => state === 'falha')) {
    const item = region().locator('details.pb', { hasText: title }).first()
    if (!(await item.evaluate((el) => (el as HTMLDetailsElement).open))) await item.locator('> summary').click()
    await button(`Aceitar este problema: ${title}`).click()
    await dialog().getByText('os testes que usam este fluxo', { exact: false }).waitFor()
    await dialog().getByRole('textbox', { name: 'Motivo (obrigatório)' }).fill('Conhecido')
    await dialog().getByRole('textbox', { name: 'Quem aceita' }).fill('Ana')
    await dialog().getByRole('button', { name: 'Aceitar problema' }).click()
    await dialog().waitFor({ state: 'hidden' })
  }
  expect((await run('Fluxo dois')).ok).toBe(true)
  expect(sentinel.errors).toEqual([])
}, 90_000)

it('um problema vira bug com severidade, regra, elemento e correção', async () => {
  await create('Vira bug', [open('/loja'), check()])
  const first = await run('Vira bug')
  const expected = { critico: 'critica', serio: 'alta', moderado: 'media', leve: 'baixa' } as const
  let number = 0
  for (const rule of ['image-alt', 'color-contrast']) {
    const problem = first.problems!.find((item) => item.rule === rule)!
    await show('Vira bug')
    const item = region().locator('details.pb', { hasText: problem.title }).first()
    if (!(await item.evaluate((el) => (el as HTMLDetailsElement).open))) await item.locator('> summary').click()
    await button(`Relatar bug: ${problem.title}`).click()
    await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
    await button('Salvar bug').click()
    await ui.getByText(/Bug \d+ salvo\./).waitFor()
    const bug = (await api<Bug[]>('listBugs')).find(({ title }) => title === problem.title)!
    expect(bug.severity).toBe(expected[problem.level])
    expect(bug.evidence.test?.rule).toBe(rule)
    for (const part of [rule, problem.elements[0]!.place, '### Como corrigir']) expect(bug.description).toContain(part)
    await show('Vira bug')
    const again = region().locator('details.pb', { hasText: problem.title }).first()
    if (!(await again.evaluate((el) => (el as HTMLDetailsElement).open))) await again.locator('> summary').click()
    await again.getByRole('button', { name: `Bug ${bug.id}`, exact: true }).waitFor()
    expect(bug.id).toBeGreaterThan(number)
    number = bug.id
  }
  expect(sentinel.errors).toEqual([])
}, 90_000)

it('não troca o axe da página, funciona com CSP restritiva e diz o que um resultado limpo não prova', async () => {
  await create('Axe da página', [open('/axe'), check(), { action: 'clicar', target: { label: 'Ver', selectors: ['#ver'] } }, { action: 'ver-texto', value: 'continua igual' }])
  await create('CSP', [open('/restrita'), check()])
  await create('Página limpa', [open('/limpa'), check('leve')])
  for (const testBrowser of ['embutido', 'chrome']) {
    await api('setSettings', { testBrowser })
    expect(await run('Axe da página'), testBrowser).toMatchObject({ ok: true })
    const strict = await run('CSP')
    expect(strict.problems?.map(({ rule }) => rule), testBrowser).toContain('image-alt')
  }
  expect((await run('Página limpa')).ok).toBe(true)
  await region().getByText('Nenhum problema encontrado. Isso não prova que a página é acessível.').waitFor()
  expect(sentinel.errors).toEqual([])
}, 90_000)
