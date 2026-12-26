import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { McpClient } from './mcp-client'
import { ExampleSystem } from './system'

const system = new ExampleSystem()
// O agente relata um defeito sem o resultado esperado. Fora do agente, organiza a nota e só completa tudo quando ela pede.
const sentinel = new TestApp(`
  if (!prompt.includes('<pedido>')) return { title: 'Total não soma o frete', description: '### Passos para reproduzir\\n1. Abra os pedidos' + (prompt.includes('nota completa') ? '\\n\\n### Resultado esperado\\nSomar o frete' : ''), severity: 'baixa' }
  if (prompt.includes('Nenhuma página aberta')) return { mensagem: 'Vou abrir', acoes: [{ acao: 'abrir', url: /http:\\/\\/[\\d.:]+/.exec(prompt)[0] + '/pedidos' }] }
  return { mensagem: 'Pronto', acoes: [], concluido: true, bugs: [{ titulo: 'Total negativo na tela', descricao: '### Passos para reproduzir\\n1. Abra os pedidos', severidade: 'nenhuma', requisicao: null, elemento: null }] }`)
const data = join(sentinel.dir, 'dados')
let ui: TestApp['ui']
let ide: McpClient | undefined
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const nav = (name: string) => ui.locator('.sidebar .nav', { hasText: new RegExp(`^\\s*${name}(?! manuais)`) })
const section = (name: string) => ui.getByRole('navigation', { name: 'Seções das configurações' }).getByRole('button', { name, exact: true })
const report = () => ui.locator('.report')
const title = () => report().getByLabel('Título')
const description = () => report().getByLabel('Descrição')
const size = (width: number, height: number) => sentinel.app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0]!.setContentSize(w!, h!), [width, height])
const settings = () => ui.evaluate(() => (window as any).sentinel.getSettings())
const bugs = () => {
  const store = new Store(data)
  try {
    return store.bugs().map(({ id }) => store.bug(id))
  } finally {
    store.close()
  }
}
/** A tela em dois tamanhos, para conferir a olho. */
const shots = async (name: string, show = async () => {}) => {
  if (!process.env['SHOTS_DIR']) return
  for (const [width, height] of [[1280, 800], [1024, 640]] as const) {
    await size(width, height)
    await show()
    await sentinel.uiShot(`${name}-${width}`)
  }
  await size(1280, 800)
}
const openReport = async () => {
  await nav('Navegador').click()
  if (!(await ui.locator('tr', { hasText: '/api/saude' }).count())) {
    await ui.getByLabel('Endereço').fill(`${system.origin}/pedidos`)
    await ui.getByLabel('Endereço').press('Enter')
  }
  // A linha escolhida antes continua aberta, e outro clique a fecharia.
  if (!(await button('Relatar requisição').count())) await ui.locator('tr', { hasText: '/api/' }).first().click()
  await button('Relatar requisição').click()
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
}

beforeAll(async () => {
  await system.start()
  mkdirSync(join(sentinel.home, '.cursor'))
  writeFileSync(join(sentinel.home, '.cursor', 'mcp.json'), '{"mcpServers":{}}')
  const store = new Store(data)
  store.saveSettings({ environments: [{ name: 'Homologação', site: system.origin, api: '' }], environment: 'Homologação' })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  ide?.stop()
  await sentinel.app?.close()
  system.stop()
}, 20_000)

it('o modelo é definido nas Configurações, com o exemplo do título', async () => {
  await button('Configurações').click()
  await section('Bugs').click()
  const form = ui.getByRole('form', { name: 'Modelo do relato' })
  await form.getByLabel('Severidade de um relato novo').selectOption({ label: 'Alta' })
  await form.getByLabel('Passos para reproduzir').check()
  await form.getByLabel('Resultado esperado').check()
  const start = form.getByLabel('Começo do título', { exact: true })
  await start.fill('[{modulo}]')
  await button('Salvar modelo').click()
  await form.getByRole('alert').getByText('{modulo} não existe. Use {ambiente}, {página} ou {projeto}.').waitFor()
  await start.fill('[]')
  await start.evaluate((field: HTMLInputElement) => field.setSelectionRange(1, 1))
  await form.getByRole('button', { name: '{ambiente}' }).click()
  expect(await start.inputValue()).toBe('[{ambiente}]')
  await form.getByText('Exemplo: [Homologação] Botão Salvar não responde').waitFor()
  await shots('modelo', () => form.scrollIntoViewIfNeeded())
  await button('Salvar modelo').click()
  await ui.getByText('Modelo salvo. Vale para os próximos relatos.').waitFor()
  expect((await settings()).bugTemplate).toEqual({ severity: 'alta', sections: ['Passos para reproduzir', 'Resultado esperado'], title: '[{ambiente}]' })
}, 60_000)

it('os campos a mascarar são experimentados antes de salvar e valem na exportação', async () => {
  await section('Privacidade').click()
  const form = ui.getByRole('form', { name: 'Outros campos para mascarar' })
  await form.getByText('Nenhum valor foi mascarado neste texto.').waitFor()
  await form.getByLabel('Nomes de campo, um por linha').fill('matrícula\nnúmero do contrato')
  const result = form.locator('.mask-result')
  await expect.poll(() => result.innerText()).toContain('[mascarado]')
  expect(await result.innerText()).toContain('Ana')
  expect((await settings()).maskFields).toEqual([])
  await shots('mascara', () => form.scrollIntoViewIfNeeded())
  await button('Salvar campos').click()
  await ui.getByText('Campos salvos. Valem para os próximos envios e exportações.').waitFor()
  expect((await settings()).maskFields).toEqual(['matrícula', 'número do contrato'])
}, 60_000)

it('o formulário abre preenchido e recusa seção vazia sem perder o texto', async () => {
  await openReport()
  expect(await title().inputValue()).toMatch(/^\[Homologação\] \S/)
  expect(await report().getByLabel('Severidade').inputValue()).toBe('alta')
  expect(await description().inputValue()).toContain('### Passos para reproduzir\n\n### Resultado esperado')
  await title().fill('[Homologação] ')
  await button('Salvar bug').click()
  await report().getByRole('alert').getByText('Escreva o título depois de [Homologação].').waitFor()
  await title().fill('[Homologação] Pedido some')
  await description().fill('### Passos para reproduzir\n1. Abra os pedidos')
  // Em uma janela baixa, o aviso não pode ficar atrás do botão de salvar.
  await size(1024, 640)
  await button('Salvar bug').click()
  const missing = report().getByRole('alert').getByText('Preencha Resultado esperado.')
  await missing.waitFor()
  await expect.poll(async () => (await missing.boundingBox())!.y + 20 < (await button('Salvar bug').boundingBox())!.y).toBe(true)
  await sentinel.uiShot('formulario-recusa')
  expect(await description().inputValue()).toBe('### Passos para reproduzir\n1. Abra os pedidos\n\n### Resultado esperado\n')
  expect(await description().evaluate((field: HTMLTextAreaElement) => field === document.activeElement && field.selectionStart === field.value.length)).toBe(true)
  expect(bugs()).toHaveLength(0)
  await shots('formulario')
  await description().press('End')
  await description().pressSequentially('A lista abre')
  await expect.poll(() => report().getByRole('alert').count()).toBe(0)
  await button('Salvar bug').click()
  await ui.getByText('Bug 1 salvo.').waitFor()
  expect(bugs()[0]).toMatchObject({ title: '[Homologação] Pedido some', severity: 'alta', missing: [] })
}, 60_000)

it('Criar com IA sem uma seção fica no formulário, e completo é salvo', async () => {
  await openReport()
  await title().fill('[Homologação] ')
  await description().fill('nota curta')
  await button('Criar com IA').click()
  await report().getByRole('alert').getByText('A IA não preencheu Resultado esperado. Complete e salve.').waitFor({ timeout: 15_000 })
  expect(await title().inputValue()).toBe('[Homologação] Total não soma o frete')
  expect(await description().inputValue()).toContain('1. Abra os pedidos')
  expect(bugs()).toHaveLength(1)
  await description().fill('nota completa')
  await button('Criar com IA').click()
  // O primeiro bug é da mesma tela: o texto da IA fica no formulário, e a pessoa decide.
  await button('Salvar assim mesmo').click({ timeout: 15_000 })
  await ui.getByText('Bug 2 salvo.').waitFor({ timeout: 15_000 })
  expect(bugs().find(({ id }) => id === 2)).toMatchObject({ title: '[Homologação] Total não soma o frete', severity: 'baixa', missing: [] })
}, 60_000)

it('o bug do agente é salvo com o aviso do que falta, e Completar leva à seção', async () => {
  await ui.evaluate((goal) => (window as any).sentinel.startAgent({ goal, context: '', docs: [], mode: 'tarefa', browser: 'embutido', viewport: null, displayId: null, showWindow: true, useLogin: false }), `Explore ${system.origin}/pedidos`)
  await expect.poll(() => bugs().length, { timeout: 25_000 }).toBe(3)
  expect(bugs().find(({ id }) => id === 3)).toMatchObject({ title: '[Homologação] Total negativo na tela', severity: 'alta', missing: ['Resultado esperado'] })
  await nav('Bugs').click()
  await sentinel.openItem('Total negativo na tela')
  const detail = ui.locator('.bug-detail')
  await detail.getByText('O agente não preencheu Resultado esperado.').waitFor()
  await shots('aviso', () => detail.getByRole('button', { name: 'Completar' }).scrollIntoViewIfNeeded())
  await detail.getByRole('button', { name: 'Completar' }).click()
  const field = detail.getByLabel('Descrição')
  expect(await field.evaluate((item: HTMLTextAreaElement) => item === document.activeElement)).toBe(true)
  await ui.keyboard.type('Total positivo')
  expect(await field.inputValue()).toBe('### Passos para reproduzir\n1. Abra os pedidos\n\n### Resultado esperado\nTotal positivo')
  await button('Salvar alterações').click()
  await ui.getByText('Bug 3 atualizado.').waitFor()
  expect(await detail.getByText('O agente não preencheu').count()).toBe(0)
}, 90_000)

it('a IDE recebe o modelo, e o bug incompleto dela é salvo com o aviso', async () => {
  await button('Configurações').click()
  await section('Inteligência artificial').click()
  const card = ui.getByRole('group', { name: 'Cursor, na IDE', exact: true })
  await card.getByRole('button', { name: 'Conectar', exact: true }).click()
  await card.getByRole('button', { name: 'Desconectar' }).waitFor()
  const { mcpServers } = JSON.parse(readFileSync(join(sentinel.home, '.cursor', 'mcp.json'), 'utf8'))
  ide = new McpClient(mcpServers.sentinelqa, 'cursor-teste')
  await ide.start()
  expect(await ide.tool('consultar_especificacoes')).toContain('"### Passos para reproduzir" e "### Resultado esperado"')
  await ide.tool('navegador_iniciar', { url: `${system.origin}/login`, objetivo: 'Acesso' })
  expect(await ide.tool('criar_bug', { titulo: 'Senha à vista', descricao: 'Resultado esperado: esconder a senha', severidade: 'critica' })).toBe('Bug 4 criado. Faltou preencher: Passos para reproduzir. Complete com atualizar_bug.')
  await ide.tool('navegador_encerrar')
  expect(bugs().find(({ id }) => id === 4)).toMatchObject({ title: '[Homologação] Senha à vista', severity: 'critica', missing: ['Passos para reproduzir'] })
  await nav('Bugs').click()
  await sentinel.openItem('Senha à vista')
  await ui.getByText('O agente não preencheu Passos para reproduzir.').waitFor()
}, 60_000)
