import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { Shop } from './shop'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const shop = new Shop()
// A IA falsa simula a lista vazia, confere o aviso e diz qual regra do documento o cenário prova.
const sentinel = new TestApp(`
  const url = /http:\\/\\/[\\d.:]+/.exec(prompt.split('<pedido>')[1])[0]
  return { mensagem: 'Vou conferir a lista vazia.', bugs: [], concluido: true, acoes: [
    { acao: 'simular', url: '/api/pedidos', metodo: 'GET', efeito: 'resposta', status: 200, corpo: '{"itens":[]}' },
    { acao: 'abrir', url: url + '/' }, { acao: 'ver-texto', valor: 'Nenhum pedido ainda' }],
    teste: { funcionalidade: 'Loja', cenario: 'Avisa quando não há pedidos', negativo: true, regras: ['O pedido vazio mostra um aviso', 'Regra que não existe'] } }
`)
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const listed = () => ui.locator('.bug-list li:not(.group)').allInnerTexts()

beforeAll(async () => {
  await shop.start()
  const store = new Store(join(sentinel.dir, 'dados'))
  const open = { action: 'abrir' as const, url: `${shop.origin}/` }
  store.addTest({ feature: 'Loja', name: 'A tela da loja não muda', viewport: { width: 800, height: 600 }, steps: [open, { action: 'ver-texto', value: 'Caneta' }, { action: 'ver-tela', name: 'Loja', tolerance: 0.5, ignore: ['#hora'] }] })
  store.addTest({ feature: 'Loja', name: 'Lista os pedidos do cliente', viewport: null, tags: ['fumaça'], steps: [open, { action: 'ver-texto', value: 'Caneta' }] })
  store.addTest({ feature: 'Conta', name: 'Nunca rodou', viewport: null, steps: [open, { action: 'ver-texto', value: 'x' }] })
  store.saveKnowledge({ id: null, title: 'Regras da loja', content: '- A tela lista os pedidos do cliente\n- O pedido vazio mostra um aviso' })
  store.saveSettings({ testBrowser: 'chrome', testWindow: false })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  shop.stop()
}, 20_000)

it('verifica a acessibilidade da página, mostra o elemento e relata como bug', async () => {
  await ui.getByLabel('Endereço', { exact: true }).fill(shop.origin)
  await ui.getByLabel('Endereço', { exact: true }).press('Enter')
  await ui.locator('.statusbar', { hasText: 'Loja' }).waitFor()
  await button('Acessibilidade').click()
  await button('Verificar esta página').click()
  const issue = ui.locator('.issue', { hasText: 'texto alternativo' }).first()
  await issue.waitFor()
  await issue.locator('summary').click()
  await issue.getByRole('button', { name: 'Mostrar na página' }).waitFor()
  await ui.waitForTimeout(300)
  await sentinel.shot('acessibilidade')
  await issue.getByRole('button', { name: 'Mostrar na página' }).click()
  await issue.getByRole('button', { name: 'Relatar bug' }).click()
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
  expect(await ui.getByLabel('Descrição').inputValue()).toContain('### O que corrigir')
  expect(await ui.locator('.facts').innerText()).toContain('img')
  await button('Salvar bug').click()
  await ui.getByText('Bug 1 salvo.').waitFor()
  expect(sentinel.errors).toEqual([])
})

it('compara a tela com a aprovada, no Chrome e no embutido, e ignora a parte marcada', async () => {
  const run = async () => (await ui.evaluate(() => window.sentinel.runTest(1))).lastRun!
  for (const browser of ['chrome', 'embutido'] as const) {
    shop.color = '#dddddd'
    await ui.evaluate((testBrowser) => window.sentinel.setSettings({ testBrowser }), browser)
    await button('Testes').click()
    await ui.getByRole('button', { name: /A tela da loja/ }).click()
    expect((await run()).message).toContain('ainda não tem uma imagem aprovada')
    await button('Navegador').click()
    await button('Testes').click()
    await ui.getByRole('button', { name: /A tela da loja/ }).click()
    await button('Aprovar a tela atual').click()
    await ui.getByText('Tela aprovada. Execute o teste para conferir.').waitFor()
    const again = await run()
    expect([browser, again.message, again.ok]).toEqual([browser, null, true])
    shop.color = '#bb8866'
    expect((await run()).message).toMatch(/A tela "Loja" mudou [\d,]+%, e o aceito é 0,5%\./)
  }
  await button('Navegador').click()
  await button('Testes').click()
  await ui.getByRole('button', { name: /A tela da loja/ }).click()
  await expect.poll(() => ui.locator('.screens figure').count()).toBe(3)
  await sentinel.uiShot('tela-mudou')
})

it('etiqueta os testes e filtra por etiqueta e por resultado', async () => {
  await button('Testes').click()
  await ui.evaluate(() => window.sentinel.runTest(2))
  await button('Navegador').click()
  await button('Testes').click()
  await ui.getByRole('group', { name: 'Resultado' }).getByRole('button', { name: /^Passou/ }).click()
  await expect.poll(listed).toEqual([expect.stringContaining('Lista os pedidos')])
  await ui.getByRole('group', { name: 'Resultado' }).getByRole('button', { name: /^Falhou/ }).click()
  await expect.poll(listed).toEqual([expect.stringContaining('A tela da loja')])
  await ui.getByRole('group', { name: 'Resultado' }).getByRole('button', { name: /^Não executado/ }).click()
  await expect.poll(listed).toEqual([expect.stringContaining('Nunca rodou')])
  await sentinel.openItem('Nunca rodou')
  await sentinel.more('Etiquetas')
  await ui.getByLabel('Etiquetas', { exact: true }).fill('@Regressão fumaça')
  await button('Salvar etiquetas').click()
  await expect.poll(() => ui.locator('.tags li').allInnerTexts()).toEqual(['regressão', 'fumaça'])
  await ui.getByRole('group', { name: 'Resultado' }).getByRole('button', { name: /^Todos/ }).click()
  await ui.getByLabel('Etiqueta', { exact: true }).selectOption('fumaça')
  await expect.poll(async () => (await listed()).length).toBe(2)
  await sentinel.runOptions()
  await sentinel.unfold('.schedule')
  await ui.getByLabel('Testes agendados').selectOption('Etiqueta fumaça')
  await expect.poll(async () => (await ui.evaluate(() => window.sentinel.getSettings())).schedule.feature).toBe('@fumaça')
  await sentinel.uiShot('testes-filtros')
})

it('mostra as regras sem teste e liga um teste a uma delas', async () => {
  await button('Cobertura').click()
  const rule = ui.locator('.rules > li', { hasText: 'lista os pedidos' })
  await rule.getByText('Sem teste').waitFor()
  await rule.getByRole('button', { name: 'Ligar teste' }).click()
  await ui.getByLabel('Teste que confere esta regra').selectOption({ label: 'Parecido: Lista os pedidos do cliente, nº 2' })
  await rule.getByText('Passou').waitFor()
  await ui.getByText('1 de 2 regras têm teste.').waitFor()
  await sentinel.uiShot('cobertura')
  await ui.getByRole('button', { name: /^Sem teste/ }).click()
  await expect.poll(() => ui.locator('.rules > li').count()).toBe(1)
  await ui.getByRole('button', { name: /^Passou/ }).click()
  await button('Lista os pedidos do cliente').click()
  await ui.locator('.covers', { hasText: 'Regras conferidas' }).waitFor()
  expect(sentinel.errors).toEqual([])
})

it('o agente simula a API em um cenário negativo, e o teste já nasce ligado à regra', async () => {
  await button('Agente').click()
  await ui.getByLabel('Pedido ao agente').fill(`Teste a lista vazia em ${shop.origin}`)
  await button('Iniciar agente').click()
  await ui.locator('.entry.fim, .entry.erro').waitFor({ timeout: 25_000 })
  expect(await ui.getByRole('log').innerText()).toContain('Teste 4 salvo: Avisa quando não há pedidos')
  // A simulação do agente termina com ele.
  await button('Navegador').click()
  await ui.locator('.statusbar', { hasText: 'Loja' }).waitFor()
  expect(await ui.locator('.simulations').count()).toBe(0)
  for (const browser of ['chrome', 'embutido'] as const) {
    await ui.evaluate((testBrowser) => window.sentinel.setSettings({ testBrowser }), browser)
    expect((await ui.evaluate(() => window.sentinel.runTest(4))).lastRun).toMatchObject({ ok: true, browser })
  }
  await button('Cobertura').click()
  await ui.getByText('2 de 2 regras têm teste.').waitFor()
  expect(sentinel.errors).toEqual([])
}, 60_000)
