import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TASK_NAME, type AiTask } from '../src/shared/task-models'
import { DEFAULT_SETTINGS, type Settings } from '../src/shared/types'
import { TestApp } from './app'
import { bug, evidence } from './fixtures'

vi.setConfig({ testTimeout: 60_000 })

// A mesma resposta serve nas duas conexões: o que muda é quem recebe o pedido.
const REPLY = `
  if (prompt.includes('<pagina_atual>') && prompt.includes('"ref"') && !prompt.includes('<pedido>')) return { ref: Number(/(\\d+)[^\\n]*Entrar/.exec(prompt.split('<pagina_atual>')[1])[1]) }
  if (!prompt.includes('<pedido>')) return { title: 'Texto pronto', description: 'Pela IA.', severity: 'media' }
  return { mensagem: 'Pronto', acoes: [], bugs: [], concluido: true }
`
const reply = new Function('prompt', REPLY) as (prompt: string) => unknown
const sentinel = new TestApp(REPLY)
let ui: TestApp['ui']
let origin = ''
let models = ['modelo-bug', 'modelo-correcao']
/** Modelo de cada pedido que chegou ao servidor. */
const asked: string[] = []
const server = createServer((request, response) => {
  if (request.url === '/v1/models') return void response.end(JSON.stringify({ data: models.map((id) => ({ id })) }))
  if (request.url === '/v1/chat/completions') {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      const { model, messages } = JSON.parse(body)
      asked.push(model)
      response.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(reply(messages[0].content)) } }] }))
    })
    return
  }
  response.setHeader('content-type', 'text/html; charset=utf-8').end('<!doctype html><title>Loja</title><h1>Loja</h1><button id="novo">Entrar</button>')
})
/** Modelo de cada pedido que chegou ao Claude. */
const claude = () => (existsSync(sentinel.commands) ? readFileSync(sentinel.commands, 'utf8').split('\n').filter((line) => line.startsWith('-p')).map((line) => /--model (\S+)/.exec(line)?.[1] ?? '') : [])
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const settings = () => api<Settings>('getSettings')
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const nav = (name: string) => ui.locator('.sidebar .nav', { hasText: new RegExp(`^\\s*${name}(?! manuais)`) }).click()
const list = (task: AiTask) => ui.locator('.task-models').getByLabel(TASK_NAME[task], { exact: true })
const shown = (label: string) => ui.getByLabel(label, { exact: true }).evaluate((select) => (select as HTMLSelectElement).selectedOptions[0]!.textContent!.trim())
const toModels = async () => {
  await nav('Configurações')
  await ui.getByRole('navigation', { name: 'Seções das configurações' }).getByRole('button', { name: 'Modelos e gastos' }).click()
  await ui.getByRole('heading', { name: 'Um modelo por tarefa' }).waitFor()
}

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const store = new Store(join(sentinel.dir, 'dados'))
  store.saveSettings({ endpoints: { ...DEFAULT_SETTINGS.endpoints, openai: `${origin}/v1` } })
  store.addBug({ evidence, images: [] }, bug)
  store.addTest({ feature: 'Loja', name: 'Entrar na loja', viewport: null, steps: [{ action: 'abrir', url: origin }, { action: 'clicar', target: { label: 'Acessar', selectors: ['#antigo'] } }] })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server.closeAllConnections()
  server.close()
}, 20_000)

it('as cinco tarefas começam na IA de sempre, e cada uma guarda a sua escolha', async () => {
  await toModels()
  await ui.getByText('A IA de sempre é Claude, Sonnet (mais recente).').waitFor()
  for (const task of Object.keys(TASK_NAME) as AiTask[]) expect(await list(task).inputValue(), task).toBe('')
  await list('bug').selectOption({ label: 'OpenAI ou compatível, modelo-bug' })
  await expect.poll(async () => (await settings()).taskModels.bug).toEqual({ connector: 'openai', model: 'modelo-bug' })
  await list('corrigir').selectOption({ label: 'OpenAI ou compatível, modelo-correcao' })
  await expect.poll(async () => (await settings()).taskModels.corrigir).toEqual({ connector: 'openai', model: 'modelo-correcao' })
  await list('explorar').selectOption({ label: 'Claude, Haiku (mais recente)' })
  await expect.poll(async () => (await settings()).taskModels.explorar).toEqual({ connector: 'claude', model: 'haiku' })
  await list('explorar').selectOption({ label: 'A IA de sempre' })
  await expect.poll(async () => (await settings()).taskModels.explorar).toBeNull()
  await list('explorar').selectOption({ label: 'Claude, Haiku (mais recente)' })
  await expect.poll(async () => (await settings()).taskModels.explorar).not.toBeNull()
  expect(await settings()).toMatchObject({ connector: 'claude', models: { claude: 'sonnet' }, taskModels: { teste: null, tarefa: null } })
  // O preço de um modelo usado só em uma tarefa fica junto dela, para contar no limite de gasto.
  const price = ui.locator('.task-models > div', { has: ui.getByLabel(TASK_NAME.bug, { exact: true }) }).locator('details.price-form')
  await price.locator('> summary').click()
  await price.getByRole('textbox', { name: 'Entrada, por milhão' }).fill('3')
  await price.getByRole('textbox', { name: 'Saída, por milhão' }).fill('15')
  await price.getByRole('button', { name: 'Salvar preço' }).click()
  await price.getByText('Preço salvo.', { exact: false }).waitFor()
  expect((await settings()).prices).toEqual({ 'openai/modelo-bug': { priceIn: 3, priceOut: 15 } })
  await sentinel.uiShot('modelos-1280')
  await ui.getByLabel('Buscar nas configurações').fill('correção')
  await ui.locator('.found', { hasText: 'Corrigir teste' }).click()
  await expect.poll(() => list('corrigir').evaluate((select) => select === document.activeElement)).toBe(true)
})

it('o relato usa a IA dele, e a troca vale só para um pedido', async () => {
  await nav('Bugs')
  await sentinel.openItem(1)
  await button('Editar').click()
  expect(await shown('IA')).toBe('OpenAI ou compatível, modelo-bug')
  await button('Organizar com IA').click()
  await button('Voltar ao meu texto').click()
  expect([asked, claude()]).toEqual([['modelo-bug'], []])
  const before = await settings()
  await ui.getByLabel('IA', { exact: true }).selectOption({ label: 'Claude, Opus (mais recente)' })
  await button('Organizar com IA').click()
  await button('Voltar ao meu texto').click()
  expect([asked, claude()]).toEqual([['modelo-bug'], ['opus']])
  // O próximo pedido volta à escolha da tarefa.
  expect(await shown('IA')).toBe('OpenAI ou compatível, modelo-bug')
  expect(await settings()).toEqual(before)
})

it('a correção de um teste não troca a IA de sempre', async () => {
  await nav('Testes')
  await sentinel.openItem('Entrar na loja')
  await button('Executar').click()
  await button('Propor correção com IA').waitFor({ timeout: 20_000 })
  expect(await shown('IA que propõe')).toBe('OpenAI ou compatível, modelo-correcao')
  const before = await settings()
  await ui.getByLabel('IA que propõe').selectOption({ label: 'Claude, Haiku (mais recente)' })
  await button('Propor correção com IA').click()
  await ui.getByText('Correção proposta').waitFor({ timeout: 20_000 })
  expect([asked, claude()]).toEqual([['modelo-bug'], ['opus', 'haiku']])
  await button('Descartar').click()
  expect(await shown('IA que propõe')).toBe('OpenAI ou compatível, modelo-correcao')
  await button('Propor correção com IA').click()
  await ui.getByText('Correção proposta').waitFor({ timeout: 20_000 })
  expect(asked).toEqual(['modelo-bug', 'modelo-correcao'])
  expect(await settings()).toEqual(before)
  await button('Descartar').click()
})

it('no agente, o modo sugere a IA dele, até a pessoa escolher outra', async () => {
  await nav('Agente')
  await ui.getByLabel('Pedido ao agente').fill(`Abra ${origin}`)
  expect(await shown('IA do agente')).toBe('Claude, Sonnet (mais recente)')
  await button('Explorar').click()
  expect(await shown('IA do agente')).toBe('Claude, Haiku (mais recente)')
  await ui.getByLabel('IA do agente').selectOption({ label: 'OpenAI ou compatível, modelo-bug' })
  await button('Só executar').click()
  expect(await shown('IA do agente')).toBe('OpenAI ou compatível, modelo-bug')
  const before = (await settings()).taskModels
  await button('Iniciar agente').click()
  await ui.locator('.entry.fim').waitFor({ timeout: 20_000 })
  expect(asked.at(-1)).toBe('modelo-bug')
  expect((await settings()).taskModels).toEqual(before)
  await button('Novo agente').click()
  await ui.getByLabel('Pedido ao agente').fill(`Abra ${origin}`)
  expect(await shown('IA do agente')).toBe('Claude, Sonnet (mais recente)')
  await button('Só executar').click()
  await button('Iniciar agente').click()
  await expect.poll(claude, { timeout: 20_000 }).toEqual(['opus', 'haiku', 'sonnet'])
})

it('um modelo que saiu e o uso só da IDE recusam com o motivo, sem enviar a outra IA', async () => {
  const sent = () => [asked.length, claude().length]
  const before = sent()
  models = ['modelo-correcao']
  await nav('Bugs')
  await sentinel.openItem(1)
  if (await button('Editar').count()) await button('Editar').click()
  await button('Organizar com IA').click()
  await ui.getByRole('alert').filter({ hasText: 'modelo-bug: este modelo não está mais disponível. Escolha outro ou volte à IA de sempre' }).waitFor()
  await toModels()
  await ui.locator('.task-models').getByText('Escolha outro modelo ou volte à IA de sempre.').waitFor()
  expect(await list('bug').evaluate((select) => (select as HTMLSelectElement).selectedOptions[0]!.textContent)).toBe('OpenAI ou compatível, modelo-bug, não disponível')
  await sentinel.uiShot('modelos-indisponivel')
  await api('setSettings', { ideOnly: true })
  await expect(api('askBug', 1, 'Texto')).rejects.toThrow('Só a IDE está liberada')
  await expect(api('startAgent', { goal: `Abra ${origin}`, context: '', docs: [], mode: 'explorar', browser: 'embutido', viewport: null, displayId: null, showWindow: false, useLogin: false })).rejects.toThrow('Só a IDE está liberada')
  await expect(api('proposeRepair', 1)).rejects.toThrow('Só a IDE está liberada')
  expect(sent()).toEqual(before)
  expect((await settings()).taskModels.bug).toEqual({ connector: 'openai', model: 'modelo-bug' })
  await ui.reload()
  await toModels()
  await ui.getByText('Nenhuma IA conectada.').waitFor()
  await ui.locator('.task-models').getByText('Só a IDE está liberada. Escolha uma IDE.').first().waitFor()
  expect(await list('bug').locator('option', { hasText: /^Claude,/ }).count()).toBe(0)
  await sentinel.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1024, 640))
  await sentinel.uiShot('modelos-so-ide-1024')
  await api('setSettings', { ideOnly: false, theme: 'papel' })
  await ui.reload()
  await toModels()
  await ui.getByText('A IA de sempre é Claude').waitFor()
  await sentinel.uiShot('modelos-1024-claro')
  await button('Trocar a IA de sempre').click()
  await ui.getByRole('heading', { name: 'Inteligência artificial' }).waitFor()
  expect(sentinel.errors).toEqual([])
})
