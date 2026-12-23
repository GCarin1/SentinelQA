import { randomUUID } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import type { SiteScreen } from '../src/shared/screens'
import type { Step, TestCase } from '../src/shared/steps'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

/** Loja com cupom, senha, botão e total. */
const SHOP = `<!doctype html><title>Loja</title><main>
<h1>Carrinho</h1>
<label for="cupom">Cupom</label> <input id="cupom">
<label for="senha">Senha</label> <input id="senha" type="password">
<button type="button" id="aplicar">Aplicar</button>
<p id="total">Total: R$ 100,00</p>
<p>Frete grátis</p>
</main><script>
aplicar.onclick = async () => {
  await fetch('/api/cupom', { method: 'POST', body: cupom.value })
  total.textContent = cupom.value === 'PROMO10' ? 'Total: R$ 90,00' : 'Total: R$ 100,00'
}
</script>`
/** O botão antigo continua na página, mas não mostra mais o saldo. */
const ACCOUNT = `<!doctype html><title>Conta</title>
<button id="botao-antigo" onclick="saida.textContent = 'Em manutenção'">Extrato</button>
<button id="botao-saldo" onclick="saida.textContent = 'Saldo: 10'">Saldo</button><p id="saida"></p>`
const ORDERS = `<!doctype html><title>Pedidos</title>
<label>Observação <input id="obs"></label><button id="enviar">Enviar pedido</button><p>Pedidos</p>`

/** Cupons que o site recebeu. */
const coupons: string[] = []
/** Testes que passaram pelo site, pela marca no endereço. */
const visits: string[] = []
let server: Server
let origin = ''

const element = (id: string, name: string, kind: string, ...selectors: string[]) => ({ id, name, kind, selectors, status: null, checkedAt: null })
const CUPOM = element('el-cupom', 'Cupom', 'textbox', 'rotulo=Cupom', '#cupom')
const APLICAR = element('el-aplicar', 'Aplicar', 'button', 'papel=button|Aplicar', '#aplicar')
const TOTAL = element('el-total', 'Total', '', '#total')
const FRETE = element('el-frete', 'Aviso de frete', '', 'body > main > p:nth-of-type(2)')
const SUMIDO = element('el-sumido', 'Finalizar compra', 'button', 'papel=button|Finalizar compra')
const SALDO = element('el-saldo', 'Ver saldo', 'button', '#botao-antigo', '#botao-saldo')
const SCREENS: SiteScreen[] = [
  { id: 'tela-loja', name: 'Loja', url: '/loja', elements: [CUPOM, APLICAR, TOTAL, FRETE, SUMIDO] },
  { id: 'tela-conta', name: 'Conta', url: '/conta', elements: [SALDO] },
]

const sentinel = new TestApp('return {}')
let ui: TestApp['ui']

const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const tests = () => api<TestCase[]>('listTests')
const screens = () => api<SiteScreen[]>('listScreens')
const find = async (name: string) => (await tests()).find((item) => item.name === name)
const actions = async (name: string) => (await find(name))!.steps.map((step) => step.action)

const targetOf = ({ id, name, selectors }: (typeof SCREENS)[number]['elements'][number]) => ({ label: name, selectors, element: id })
const open = (path: string): Step => ({ action: 'abrir', url: `${origin}${path}` })
const couponSteps = (): Step[] => [
  open('/loja'),
  { action: 'preencher', target: targetOf(CUPOM), value: 'PROMO10' },
  { action: 'clicar', target: targetOf(APLICAR) },
  { action: 'ver-texto', value: '90,00' },
]
const create = (name: string, steps: Step[], tags: string[] = []) => api<TestCase>('saveTest', { id: null, feature: 'Loja', name, folder: '', tags, covers: [], examples: null, steps })

const button = (name: string) => ui.getByRole('button', { name, exact: true })
const field = (name: string) => ui.getByRole('textbox', { name, exact: true }).or(ui.getByRole('combobox', { name, exact: true }))
const dialog = () => ui.getByRole('dialog')
const part = (name: 'Testes' | 'Telas' | 'Suítes') => ui.getByRole('group', { name: 'Partes do projeto' }).getByRole('button', { name: new RegExp(`^${name}`) }).click()
const toTests = async () => {
  await button('Testes').click()
  await part('Testes')
}

const builder = () => ui.getByRole('form', { name: 'Construtor de teste' })
const items = () => ui.getByRole('list', { name: 'Passos' }).locator(':scope > li')
const head = (index: number) => items().nth(index).locator('button[aria-expanded]').first()
const opened = () => items().filter({ has: ui.locator('button[aria-expanded="true"]') })
const addBar = () => ui.getByRole('group', { name: /^Acrescentar (o primeiro passo|depois do passo \d+)$/ })
const addFrom = async (menu: 'Mais' | 'Conferência', item: string) => {
  await addBar().getByRole('button', { name: menu, exact: true }).click()
  await ui.locator(':popover-open').getByRole('menuitem', { name: item, exact: true }).click()
}
const addOpenAddress = async (path: string) => {
  await addFrom('Mais', 'Abrir outro endereço')
  await opened().getByRole('textbox').fill(`${origin}${path}`)
}
const addAction = async (screen: string, name: string, what: string, value?: string) => {
  await addBar().getByRole('button', { name: 'Ação', exact: true }).click()
  await field('Tela').selectOption({ label: screen })
  await field('Elemento').selectOption({ label: name })
  await field('O que fazer').selectOption({ label: what })
  if (value !== undefined) await field('Valor').fill(value)
}
const editSteps = async (name: string) => {
  await toTests()
  await sentinel.openItem(name)
  await button('Editar passos').click()
  await builder().waitFor()
}
const openScreen = async (name: string) => {
  await button('Testes').click()
  await part('Telas')
  await ui.getByRole('button', { name: new RegExp(`^${name}`) }).click()
}
const elementRow = (name: string) => ui.getByRole('row').filter({ has: button(name) })

/** Roda um código na página testada, que está no navegador embutido. */
const inSite = <T>(code: string): Promise<T> =>
  sentinel.app.evaluate(
    ({ webContents }, [script, host]) => webContents.getAllWebContents().find((wc) => wc.getURL().startsWith(host!))!.executeJavaScript(script!),
    [code, origin] as const,
  )
/** Clique de verdade no centro do elemento, e digitação se houver texto. */
async function useSite(selector: string, text = '') {
  const at = await inSite<{ x: number; y: number }>(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
  const press = { button: 'left', clickCount: 1, ...at }
  const events = [{ type: 'mouseMove', ...at }, { type: 'mouseDown', ...press }, { type: 'mouseUp', ...press }, ...[...text].map((keyCode) => ({ type: 'char', keyCode }))]
  await sentinel.app.evaluate(
    ({ webContents }, [list, host]) => {
      const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith(host))!
      wc.focus()
      for (const event of list) wc.sendInputEvent(event as never)
    },
    [events, origin] as const,
  )
}

beforeAll(async () => {
  server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url!, 'http://x')
    if (pathname === '/api/cupom') {
      let body = ''
      request.on('data', (chunk) => (body += chunk))
      request.on('end', () => (coupons.push(body), response.end('ok')))
      return
    }
    const mark = searchParams.get('marca')
    if (mark) visits.push(mark)
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(pathname === '/conta' ? ACCOUNT : pathname === '/pedidos' ? ORDERS : SHOP)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const store = new Store(join(sentinel.dir, 'dados'))
  for (const screen of SCREENS) store.saveSiteScreen(screen)
  store.saveSettings({ testBrowser: 'chrome', testWindow: false })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)

// Cada caso começa com a janela limpa, para uma falha não arrastar os seguintes.
beforeEach(async () => {
  sentinel.explainFailure()
  await ui.reload()
  await ui.getByText('SentinelQA', { exact: true }).waitFor()
  await button('Testes').click()
})
afterEach(async () => {
  await api('discardRecording').catch(() => {})
})
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('um teste montado só com escolhas na interface passa na execução', async () => {
  const empty = button('Montar passos')
  if ((await tests()).length === 0) await empty.click()
  else await sentinel.menu('Criar teste', 'Montar passos')
  await builder().waitFor()
  await field('Cenário').fill('Cupom dá desconto')
  await field('Funcionalidade').fill('Loja')

  await addOpenAddress('/loja')
  await addAction('Loja', 'Cupom', 'Preencher', 'PROMO10')
  // O botão vem do painel de peças, já com a ação usual.
  const parts = ui.getByRole('complementary', { name: 'Peças do projeto' })
  const screen = parts.getByRole('button', { name: /^Loja/ })
  if ((await screen.getAttribute('aria-expanded')) !== 'true') await screen.click()
  await parts.getByRole('button', { name: /^Aplicar\s*Clicar$/ }).click()
  await addAction('Loja', 'Total', 'Conferir o texto', '90,00')
  await addFrom('Conferência', 'Um texto aparece')
  await opened().getByRole('textbox').fill('Frete grátis')

  await expect.poll(() => items().count()).toBe(5)
  expect(await opened().count()).toBe(1)
  expect(await head(1).innerText()).toContain('preencho "Cupom" com "PROMO10"')

  const before = coupons.length
  await button('Salvar e executar').click()
  await vi.waitFor(async () => expect((await find('Cupom dá desconto'))?.lastRun).toMatchObject({ ok: true }), 20_000)
  expect(coupons.slice(before)).toEqual(['PROMO10'])
  expect((await find('Cupom dá desconto'))!.steps).toMatchObject([
    { action: 'abrir', url: `${origin}/loja` },
    { action: 'preencher', value: 'PROMO10', target: { element: 'el-cupom', selectors: CUPOM.selectors } },
    { action: 'clicar', target: { element: 'el-aplicar' } },
    { action: 'ver-valor', value: '90,00', target: { element: 'el-total' } },
    { action: 'ver-texto', value: 'Frete grátis' },
  ])
}, 60_000)

it('um trecho gravado entra no ponto escolhido do teste, sem mostrar a senha', async () => {
  await create('Trecho gravado', [open('/loja'), { action: 'preencher', target: targetOf(CUPOM), value: 'PROMO10' }, { action: 'ver-texto', value: '90,00' }])
  await api('navigate', `${origin}/loja`)
  const senha = randomUUID().slice(0, 8)
  await editSteps('Trecho gravado')
  await head(0).click()
  await button('Gravar daqui').click()
  const panel = ui.getByRole('complementary', { name: 'Gravação' })
  await panel.getByRole('button', { name: 'Usar no teste' }).waitFor()
  await vi.waitFor(async () => expect(await inSite('document.readyState')).toBe('complete'))

  await useSite('#senha', senha)
  await panel.getByText(/preencho "Senha"/).waitFor()
  await useSite('#aplicar')
  await panel.getByText(/clico em "Aplicar"/).waitFor()
  expect(await panel.innerText()).not.toContain(senha)
  await panel.getByRole('button', { name: 'Usar no teste' }).click()

  await builder().waitFor()
  await expect.poll(() => items().count()).toBe(5)
  const lines = await items().allInnerTexts()
  expect(lines[1]).toContain('preencho "Senha" com a senha de teste')
  expect(lines[2]).toContain('clico em "Aplicar"')
  expect(lines[3]).toContain('preencho "Cupom"')
  expect(await builder().innerText()).not.toContain(senha)
  // Nada foi salvo ainda.
  expect(await actions('Trecho gravado')).toEqual(['abrir', 'preencher', 'ver-texto'])

  await button('Salvar teste').click()
  await vi.waitFor(async () => expect(await actions('Trecho gravado')).toEqual(['abrir', 'preencher', 'clicar', 'preencher', 'ver-texto']))
  const saved = (await find('Trecho gravado'))!.steps
  expect(saved[1]).toMatchObject({ secret: true, target: { label: 'Senha' } })
  expect(saved[3]).toMatchObject({ target: { element: 'el-cupom' } })
}, 60_000)

it('a senha de um passo salvo não aparece no construtor', async () => {
  const senha = randomUUID().slice(0, 8)
  await create('Senha oculta', [open('/loja'), { action: 'preencher', target: { label: 'Senha', selectors: ['rotulo=Senha'] }, value: senha, secret: true }, { action: 'ver-texto', value: 'Carrinho' }])
  await editSteps('Senha oculta')
  expect(await head(1).innerText()).toContain('a senha de teste')
  await head(1).click()
  const shown = () => ui.locator('input:not([type="password"]), textarea').evaluateAll((list) => list.map((input) => (input as HTMLInputElement).value).join('\n'))
  expect(await ui.locator('body').innerText()).not.toContain(senha)
  expect(await shown()).not.toContain(senha)
  await button('Ver código').click()
  await button('Ver passos').waitFor()
  expect(await ui.locator('body').innerText()).not.toContain(senha)
})

it('conferir uma tela mostra quais elementos estão estáveis, frágeis e não achados', async () => {
  await api('navigate', `${origin}/loja`)
  await openScreen('Loja')
  await button('Conferir no site').click()
  await vi.waitFor(async () => {
    expect(await elementRow('Cupom').innerText()).toContain('Estável')
    expect(await elementRow('Aviso de frete').innerText()).toContain('Frágil')
    expect(await elementRow('Finalizar compra').innerText()).toContain('Não achado')
  }, 15_000)
  const loja = (await screens()).find(({ id }) => id === 'tela-loja')!
  expect(Object.fromEntries(loja.elements.map(({ id, status }) => [id, status]))).toMatchObject({
    'el-cupom': 'estavel',
    'el-aplicar': 'estavel',
    'el-frete': 'fragil',
    'el-sumido': 'nao-achado',
  })
}, 40_000)

it('reordena os passos só com o teclado, o foco acompanha, e sair sem salvar pergunta', async () => {
  await create('Ordem dos passos', couponSteps())
  const original = ['abrir', 'preencher', 'clicar', 'ver-texto']
  await editSteps('Ordem dos passos')
  const focused = (index: number) => vi.waitFor(async () => expect(await head(index).evaluate((node) => node === document.activeElement)).toBe(true))

  await head(1).focus()
  await ui.keyboard.press('Enter')
  await expect.poll(() => head(1).getAttribute('aria-expanded')).toBe('true')
  await ui.keyboard.press('Escape')
  await expect.poll(() => head(1).getAttribute('aria-expanded')).toBe('false')
  await focused(1)

  await ui.keyboard.press('Alt+ArrowDown')
  await focused(2)
  expect(await head(2).innerText()).toContain('preencho "Cupom"')
  await ui.keyboard.press('Alt+ArrowDown')
  await focused(3)
  await ui.keyboard.press('Alt+ArrowUp')
  await focused(2)
  expect(await head(1).innerText()).toContain('clico em "Aplicar"')
  await ui.getByText('Não salvo', { exact: true }).waitFor()

  for (const leave of [() => button('Voltar aos testes').click(), () => builder().getByRole('button', { name: 'Cancelar', exact: true }).click(), () => button('Bugs').click()]) {
    await leave()
    await dialog().getByRole('button', { name: 'Sair sem salvar' }).waitFor()
    await dialog().getByRole('button', { name: 'Cancelar' }).click()
    expect(await head(2).innerText()).toContain('preencho "Cupom"')
  }
  expect(await actions('Ordem dos passos')).toEqual(original)

  await button('Salvar teste').click()
  await vi.waitFor(async () => expect(await actions('Ordem dos passos')).toEqual(['abrir', 'clicar', 'preencher', 'ver-texto']))
}, 60_000)

it('avisa que o teste sem conferência não confere nada e ainda deixa salvar', async () => {
  await sentinel.menu('Criar teste', 'Montar passos')
  await field('Cenário').fill('Sem conferência')
  await field('Funcionalidade').fill('Loja')
  await addOpenAddress('/loja')
  await addAction('Loja', 'Aplicar', 'Clicar')
  const warning = dialog().filter({ hasText: 'Este teste não confere nada' })

  await button('Salvar teste').click()
  await warning.getByRole('button', { name: 'Voltar', exact: true }).click()
  await warning.waitFor({ state: 'hidden' })
  expect(await find('Sem conferência')).toBeUndefined()
  expect(await items().count()).toBe(2)

  await button('Salvar teste').click()
  await warning.getByRole('button', { name: 'Salvar assim' }).click()
  await vi.waitFor(async () => expect(await actions('Sem conferência')).toEqual(['abrir', 'clicar']))
}, 40_000)

it('excluir um elemento em uso lista os testes afetados e pede confirmação', async () => {
  await create('Usa o total', [open('/loja'), { action: 'ver-elemento', target: targetOf(TOTAL) }])
  await create('Também usa o total', [open('/loja'), { action: 'ver-valor', target: targetOf(TOTAL), value: '100,00' }])
  const has = async () => (await screens()).find(({ id }) => id === 'tela-loja')!.elements.some(({ id }) => id === 'el-total')
  await openScreen('Loja')
  await button('Total').click()
  await ui.getByRole('complementary', { name: 'Total' }).getByRole('button', { name: 'Excluir elemento' }).click()
  const question = dialog().filter({ hasText: 'Excluir "Total"?' })
  await question.getByText(/Usa o total/).first().waitFor()
  await question.getByText(/Também usa o total/).waitFor()
  await question.getByRole('button', { name: 'Cancelar' }).click()
  await question.waitFor({ state: 'hidden' })
  expect(await has()).toBe(true)

  await ui.getByRole('complementary', { name: 'Total' }).getByRole('button', { name: 'Excluir elemento' }).click()
  await question.getByRole('button', { name: 'Excluir mesmo assim' }).click()
  await vi.waitFor(async () => expect(await has()).toBe(false))
  // O teste continua, com a última forma de achar o elemento.
  expect((await find('Usa o total'))!.steps[1]).toMatchObject({ target: { label: 'Total', selectors: ['#total'] } })
}, 40_000)

it('corrigir um elemento corrige o teste que o usa', async () => {
  const { id } = await create('Consulta o saldo', [open('/conta'), { action: 'clicar', target: targetOf(SALDO) }, { action: 'ver-texto', value: 'Saldo: 10' }])
  expect((await api<TestCase>('runTest', id)).lastRun).toMatchObject({ ok: false, failedStep: 2 })

  await openScreen('Conta')
  await button('Ver saldo').click()
  const panel = ui.getByRole('complementary', { name: 'Ver saldo' })
  await panel.getByRole('group', { name: 'Como o teste acha este elemento' }).or(panel.getByRole('radiogroup', { name: 'Como o teste acha este elemento' })).getByRole('radio', { name: /botao-saldo/ }).check()
  await panel.getByRole('button', { name: 'Salvar elemento' }).click()

  await vi.waitFor(async () => expect((await find('Consulta o saldo'))!.steps[1]).toMatchObject({ target: { element: 'el-saldo', selectors: expect.arrayContaining(['#botao-saldo']) } }))
  expect(((await find('Consulta o saldo'))!.steps[1] as { target: { selectors: string[] } }).target.selectors[0]).toBe('#botao-saldo')
  expect((await api<TestCase>('runTest', id)).lastRun).toMatchObject({ ok: true })
}, 60_000)

it('organizar em telas não muda nada antes de confirmar e aplica só o que foi marcado', async () => {
  const send = { label: 'Enviar pedido', selectors: ['papel=button|Enviar pedido', '#enviar'] }
  const note = { label: 'Observação', selectors: ['rotulo=Observação', '#obs'] }
  await create('Envia o pedido', [open('/pedidos'), { action: 'preencher', target: note, value: 'urgente' }, { action: 'clicar', target: send }, { action: 'ver-texto', value: 'Pedidos' }])
  const state = async () => JSON.stringify([await tests(), await screens()])
  const before = await state()
  const propose = async () => {
    await button('Testes').click()
    await part('Telas')
    await button('Organizar em telas').click()
    await ui.getByRole('button', { name: 'Criar telas escolhidas' }).waitFor()
  }

  await propose()
  expect(await state()).toBe(before)
  await button('Cancelar').click()
  await ui.getByRole('button', { name: 'Criar telas escolhidas' }).waitFor({ state: 'hidden' })
  expect(await state()).toBe(before)

  await propose()
  for (const box of await ui.getByRole('checkbox').all()) await box.uncheck()
  await ui.getByRole('checkbox', { name: /Enviar pedido/ }).check()
  expect(await state()).toBe(before)
  await button('Criar telas escolhidas').click()

  await vi.waitFor(async () => expect((await find('Envia o pedido'))!.steps[2]).toHaveProperty('target.element'))
  const all = (await screens()).flatMap(({ elements }) => elements.map(({ name }) => name))
  expect(all).toContain('Enviar pedido')
  expect(all).not.toContain('Observação')
  const steps = (await find('Envia o pedido'))!.steps
  expect(steps[1]).toEqual({ action: 'preencher', target: note, value: 'urgente' })
  expect(steps[2]).toMatchObject({ action: 'clicar', target: { selectors: send.selectors } })
}, 40_000)

it('uma suíte executa só os testes com as etiquetas dela', async () => {
  const marked = (mark: string, ...tags: string[]) => create(`Suíte ${mark}`, [open(`/loja?marca=${mark}`), { action: 'ver-texto', value: 'Carrinho' }], tags)
  await marked('a', 'fumaça')
  await marked('b', 'rápido', 'lento')
  await marked('c', 'lento')
  await marked('d')

  await button('Testes').click()
  await part('Suítes')
  await button('Criar suíte').first().click()
  await field('Nome da suíte').fill('Entrada da loja')
  await field('Objetivo').selectOption({ label: 'Fumaça' })
  await field('Etiquetas da suíte').fill('FUMACA, rapido')
  await button('Salvar suíte').click()

  const run = button('Executar a suíte Entrada da loja')
  await run.waitFor()
  await button('Editar a suíte Entrada da loja').waitFor()
  const card = ui.locator('li, tr, article, section').filter({ has: run }).last()
  expect(await card.innerText()).toMatch(/\b2 testes\b/)

  visits.length = 0
  await run.click()
  await vi.waitFor(async () => {
    expect((await find('Suíte a'))!.lastRun).toMatchObject({ ok: true })
    expect((await find('Suíte b'))!.lastRun).toMatchObject({ ok: true })
  }, 30_000)
  // O aviso do fim do grupo garante que nada mais vai chegar ao site.
  await ui.getByText(/Os 2 testes passaram|2 testes passaram/).first().waitFor()
  expect([...visits].sort()).toEqual(['a', 'b'])
  const ran = (await tests()).filter(({ name }) => name.startsWith('Suíte ') && name !== 'Suíte a' && name !== 'Suíte b')
  expect(ran.map(({ lastRun }) => lastRun)).toEqual([null, null])

  await toTests()
  await sentinel.runOptions()
  expect((await ui.getByLabel('Testes agendados').locator('option').allTextContents()).join('\n')).toContain('Entrada da loja')
  expect(sentinel.errors).toEqual([])
}, 60_000)
