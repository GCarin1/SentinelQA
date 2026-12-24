import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'

/** O que a pessoa digita não se perde sem ela saber, e um clique duplo não faz a ação duas vezes. */
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const server = createServer((request, response) =>
  request.url === '/api/pedidos'
    ? response.setHeader('content-type', 'application/json').end('[]')
    : response.setHeader('content-type', 'text/html; charset=utf-8').end('<title>Loja</title><h1>Loja</h1><script>fetch("/api/pedidos")</script>'),
)
const api = <T>(name: string, ...args: unknown[]): Promise<T> =>
  ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const part = (name: string) => ui.locator('.register-head').getByRole('button', { name: new RegExp(`^${name}`) })
const LONG = 'nomesemespaco'.repeat(20)
/** Confere a pergunta e fica na edição, ou sai dela. */
const asked = async (what: string, leave = false) => {
  const dialog = ui.locator('dialog[open]', { hasText: `Sair sem salvar ${what}?` })
  await dialog.getByRole('button', { name: leave ? 'Sair sem salvar' : 'Cancelar', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
}

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const store = new Store(join(sentinel.dir, 'dados'))
  const steps = [{ action: 'abrir' as const, url: `${origin}/` }, { action: 'ver-texto' as const, value: 'Ausente' }]
  store.addMethod({ name: 'Abrir a loja', params: [], steps })
  store.addTest({ feature: 'Loja', name: 'Falha', folder: 'Compras/Carrinho', viewport: null, steps })
  store.addTest({ feature: 'Loja', name: 'Usa o fluxo', folder: 'Compras/Pagamento', viewport: null, steps: [{ action: 'usar', method: 'Abrir a loja', values: {} }] })
  store.saveKnowledge({ id: null, title: 'Regras', content: '- O desconto deve ser < 10%\n- O desconto deve ser > 10%' })
  store.saveSettings({ data: [{ name: 'cupom', value: 'A', secret: false }], lastUrl: `${origin}/`, testWatch: false })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await sentinel.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1100, 700))
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close().catch(() => {})
  server.closeAllConnections()
  server.close()
}, 20_000)

it('uma pasta que só tem subpastas aparece e é executada inteira', async () => {
  await button('Testes').click()
  await button('Executar a pasta Compras').click()
  await ui.getByRole('status', { name: 'Resultado da execução em grupo' }).getByText('2 de 2 falharam').waitFor({ timeout: 25_000 })
  await sentinel.uiShot('pasta')
}, 40_000)

it('o relato de uma falha continua ao voltar de outra página', async () => {
  await sentinel.openItem('Falha')
  await button('Relatar bug').click()
  await ui.locator('.report').getByLabel('Título').fill('Texto não aparece')
  await ui.locator('.report').getByLabel('Descrição').fill('Escrevi bastante.')
  await button(/^Bugs/).click()
  await button('Testes').click()
  await part('Dados').click()
  await part('Testes').click()
  expect(await ui.locator('.report').getByLabel('Descrição').inputValue()).toBe('Escrevi bastante.')
  await button('Salvar bug').click()
  await ui.getByText('Bug 1 salvo.').waitFor()
  expect(await api('listBugs')).toMatchObject([{ title: 'Texto não aparece', description: 'Escrevi bastante.' }])
})

it('duplicar e editar os passos perguntam pelo nome que não foi salvo', async () => {
  await sentinel.more('Renomear')
  await ui.getByLabel('Cenário', { exact: true }).fill('Outro')
  await sentinel.more('Duplicar')
  await asked('o novo nome')
  await button('Editar passos').click()
  await asked('o novo nome', true)
  await ui.getByRole('list', { name: 'Passos' }).waitFor()
  await button('Cancelar').first().click()
})

it('um dado ou uma suíte excluída fecha o formulário dela, e trocar de suíte pergunta', async () => {
  await part('Dados').click()
  await button('Editar cupom').click()
  await ui.getByLabel('Valor', { exact: true }).fill('B')
  await button('Excluir dado cupom').click()
  await button('Excluir dado').click()
  await ui.getByText('Dado excluído.').waitFor()
  expect(await button('Salvar dado').count()).toBe(0)

  await part('Suítes').click()
  for (const name of ['Uma', 'Duas']) {
    await button('Criar suíte').first().click()
    await ui.getByLabel('Nome da suíte').fill(name)
    await ui.getByLabel('Etiquetas da suíte').fill(name)
    await button('Salvar suíte').click()
    await button(`Editar a suíte ${name}`).waitFor()
  }
  await button('Editar a suíte Uma').click()
  await ui.getByLabel('Nome da suíte').fill('Três')
  await button('Editar a suíte Duas').click()
  await asked('a suíte')
  await button('Excluir a suíte Uma').click()
  await button('Excluir suíte').click()
  await ui.getByLabel('Nome da suíte').waitFor({ state: 'detached' })
})

it('no fluxo, o nome é salvo antes dos passos e não passa do limite', async () => {
  await part('Fluxos').click()
  await button('Renomear').click()
  await ui.getByLabel('Nome do fluxo').fill(LONG)
  expect(await button('Editar passos').isDisabled()).toBe(true)
  await button('Usa o fluxo').click()
  await asked('o novo nome')
  await ui.getByLabel('Nome do fluxo').press('End')
  await ui.keyboard.type('mais')
  await button('Salvar nome').click()
  await expect.poll(() => ui.locator('.detail-head h2').innerText()).toBe(LONG.slice(0, 80))
})

it('uma tela com nome repetido mantém o que foi digitado, e o elemento pergunta antes de fechar', async () => {
  const element = { id: '', name: LONG, kind: 'botao', selectors: ['texto=Loja'], status: null, checkedAt: null }
  await api('saveScreen', { id: '', name: 'Início', url: '/', elements: [element] })
  await api('saveScreen', { id: '', name: 'Carrinho', url: '/carrinho', elements: [] })
  await part('Telas').click()
  await button(/^Início/).click()
  await sentinel.menu('Mais da tela', 'Renomear tela')
  await ui.getByLabel('Nome da tela').fill('Carrinho')
  await button('Salvar tela').click()
  await ui.locator('.toast[data-open=true]').waitFor()
  expect(await ui.getByLabel('Nome da tela').inputValue()).toBe('Carrinho')
  await button(/^Carrinho/).click()
  await asked('o novo nome')
  await ui.locator('.screen-detail').getByRole('button', { name: 'Cancelar' }).click()
  await button(LONG.slice(0, 80)).click()
  await ui.getByLabel('Nome usado nos testes').fill('Entrar')
  await sentinel.uiShot('elemento')
  await ui.locator('.element-panel').getByRole('button', { name: 'Fechar' }).click()
  await asked('o elemento', true)
  await ui.locator('.element-panel').waitFor({ state: 'detached' })
})

it('uma medida recusada volta à anterior, e o clique duplo na requisição cria um teste só', async () => {
  await button('Navegador').click()
  await ui.getByLabel('Endereço', { exact: true }).press('Enter')
  await ui.getByLabel('Viewport').selectOption('custom')
  const width = ui.getByLabel('Largura', { exact: true })
  const before = await width.inputValue()
  await width.fill('-5')
  await width.press('Enter')
  await expect.poll(() => width.inputValue()).toBe(before)
  await ui.getByLabel('Altura', { exact: true }).fill('900')
  await ui.getByLabel('Altura', { exact: true }).press('Enter')
  await ui.locator('.statusbar', { hasText: `${before} x 900` }).waitFor()
  const total = (await api<unknown[]>('listTests')).length
  await ui.locator('.network tr', { hasText: '/api/pedidos' }).first().click()
  await button('Criar teste').dblclick()
  await expect.poll(async () => (await api<unknown[]>('listTests')).length).toBe(total + 1)
  await ui.waitForTimeout(500)
  expect(await api<unknown[]>('listTests')).toHaveLength(total + 1)
})

it('no conhecimento, o aprendizado pergunta, e uma especificação salva está salva', async () => {
  await button('Conhecimento').click()
  await ui.getByLabel('Título').fill('Regras da loja ')
  await button('Salvar').click()
  await ui.getByText('Especificação salva.').waitFor()
  await button(/Aprendido/).click()
  await button('Novo').click()
  await ui.getByLabel('Título').fill('Horário')
  await ui.getByLabel('Conteúdo').fill('Às 18h.')
  await button('Salvar').dblclick()
  await ui.getByRole('heading', { name: 'Editar aprendizado' }).waitFor()
  expect(await api<unknown[]>('listLessons')).toHaveLength(1)
  await ui.getByLabel('Conteúdo').fill('Às 19h.')
  await button('Novo').click()
  await asked('o aprendizado')
  await button('Cobertura').click()
  await asked('o aprendizado', true)
})

it('na cobertura, os dois botões cabem, e regras com sinais diferentes não se confundem', async () => {
  const rule = (text: string) => ui.locator('.rules > li', { hasText: text })
  const [ask, link] = [rule('< 10%').getByRole('button', { name: 'Pedir ao agente' }), rule('< 10%').getByRole('button', { name: 'Ligar teste' })]
  const [a, b, line] = await Promise.all([ask.boundingBox(), link.boundingBox(), rule('< 10%').boundingBox()])
  expect(b!.width).toBeGreaterThan(90)
  expect(b!.x).toBeGreaterThanOrEqual(a!.x + a!.width)
  expect(b!.x + b!.width).toBeLessThanOrEqual(line!.x + line!.width + 1)
  await sentinel.uiShot('regras')
  await link.click()
  await ui.getByLabel('Teste que confere esta regra').selectOption('1')
  await rule('< 10%').getByText('Falhou').waitFor()
  await rule('> 10%').getByText('Sem teste').waitFor()
})

it('nas configurações, Enter abre o que fica em outra página, e o limite digitado pergunta', async () => {
  await button('Configurações').click()
  await ui.locator('.subnav').getByRole('button', { name: 'Modelos e gastos' }).click()
  await ui.getByLabel('Por mês').fill('30')
  await ui.locator('.sidebar').getByRole('button', { name: 'Testes', exact: true }).click()
  await asked('os limites de gasto', true)
  await button('Configurações').click()
  const search = ui.getByRole('searchbox', { name: 'Buscar nas configurações' })
  await search.fill('viewport')
  await search.press('Enter')
  await vi.waitFor(async () => expect(await ui.getByLabel('Endereço', { exact: true }).isVisible()).toBe(true))
  expect(sentinel.errors).toEqual([])
})
