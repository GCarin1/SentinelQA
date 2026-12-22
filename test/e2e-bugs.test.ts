import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { evidence } from './fixtures'
import { ExampleSystem } from './system'

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const system = new ExampleSystem()
// O agente relata dois defeitos e termina. Fora do agente, organiza o texto de um bug.
const sentinel = new TestApp(`
  if (!prompt.includes('<pedido>')) return { title: 'Texto do Claude', description: 'x', severity: 'media' }
  return { mensagem: 'Pronto', acoes: [], concluido: true, bugs: [
    { titulo: 'Defeito um', descricao: 'a', severidade: 'alta', requisicao: null },
    { titulo: 'Defeito dois', descricao: 'b', severidade: 'baixa', requisicao: null },
  ] }`)
const data = join(sentinel.dir, 'dados')
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const nav = (name: string) => ui.locator('.sidebar button', { hasText: name })
const groups = () => ui.locator('.bug-list .folder').allInnerTexts().then((all) => all.map((text) => text.replace(/\s+/g, ' ').trim()))
const saved = () => {
  const store = new Store(data)
  try {
    return store.bugs().map(({ id }) => id)
  } finally {
    store.close()
  }
}

beforeAll(async () => {
  await system.start()
  const store = new Store(data)
  for (const title of ['Antigo um', 'Antigo dois']) store.addBug({ evidence, images: [{ name: 'pagina.png', label: 'Página', dataUrl: PNG }] }, { title, description: 'd', severity: 'media' }, { unseen: false })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  system.stop()
}, 20_000)

it('os bugs do agente aparecem como novos na barra lateral e somem depois da visita', async () => {
  expect(await nav('Bugs').locator('.count').count()).toBe(0)
  await ui.evaluate((goal) => (window as any).sentinel.startAgent({ goal, context: '', docs: [], mode: 'tarefa', browser: 'embutido', viewport: null, displayId: null, showWindow: true, useLogin: false }), `Explore ${system.origin}/login`)
  await expect.poll(() => nav('Bugs').locator('.count').innerText(), { timeout: 20_000 }).toContain('2')
  await sentinel.uiShot('bugs-novos')
  await nav('Bugs').click()
  await expect.poll(() => ui.locator('.bug-list .new').count()).toBe(2)
  expect(await nav('Bugs').locator('.count').count()).toBe(0)
  await nav('Testes').click()
  await ui.getByText('Nenhum teste salvo').waitFor()
  expect(await nav('Bugs').locator('.count').count()).toBe(0)
  await nav('Bugs').click()
  await ui.locator('.bug-list button', { hasText: 'Defeito um' }).waitFor()
  expect(await ui.locator('.bug-list .new').count()).toBe(0)
}, 40_000)

it('reúne os bugs da mesma execução e troca o agrupamento', async () => {
  const today = new Date().toLocaleDateString('pt-BR')
  await expect.poll(groups).toEqual([`Agente: Explore ${system.origin}/login 2`, `Relatos de ${today} 2`])
  await sentinel.uiShot('bugs-grupos')
  await ui.locator('.folder button', { hasText: 'Agente' }).click()
  await expect.poll(() => ui.locator('.bug-list button', { hasText: 'Defeito' }).count()).toBe(0)
  await ui.getByLabel('Agrupar por').selectOption('severidade')
  await expect.poll(groups).toEqual(['Alta 1', 'Média 2', 'Baixa 1'])
  await ui.getByLabel('Agrupar por').selectOption('execucao')
})

it('só salva quando algo mudou e pergunta antes de perder a edição', async () => {
  await nav('Bugs').click()
  await ui.locator('.bug-list button', { hasText: 'Antigo um' }).click()
  const save = button('Salvar alterações')
  const title = ui.getByLabel('Título')
  expect(await save.isDisabled()).toBe(true)
  await title.fill('Antigo mudado')
  expect(await save.isEnabled()).toBe(true)
  await title.fill('Antigo um')
  expect(await save.isDisabled()).toBe(true)
  // Um espaço no fim não é salvo, então também não conta como mudança.
  await title.fill('Antigo um ')
  expect(await save.isDisabled()).toBe(true)
  await title.fill('Antigo mudado ')
  for (const leave of [() => nav('Testes').click(), () => ui.locator('.bug-list button', { hasText: 'Antigo dois' }).click()]) {
    await leave()
    await ui.getByText('Sair sem salvar o bug?').waitFor()
    await button('Cancelar').click()
    expect(await title.inputValue()).toBe('Antigo mudado ')
  }
  // Um filtro que esconde o bug não joga a edição fora.
  await ui.getByLabel('Buscar bugs').fill('Defeito')
  await expect.poll(() => ui.locator('.bug-list button', { hasText: 'Antigo' }).count()).toBe(0)
  expect(await title.inputValue()).toBe('Antigo mudado ')
  await ui.getByLabel('Buscar bugs').fill('')
  await save.click()
  await ui.getByText('Bug 1 atualizado.').waitFor()
  await expect.poll(() => save.isDisabled()).toBe(true)
  await nav('Testes').click()
  await ui.getByText('Nenhum teste salvo').waitFor()
  await nav('Bugs').click()
  await ui.locator('.bug-list button', { hasText: 'Antigo mudado' }).waitFor()
})

it('organiza o texto com a IA escolhida na tela', async () => {
  await sentinel.app.evaluate(({ safeStorage }) => safeStorage.setUsePlainTextEncryption(true))
  await ui.evaluate(async (origin) => {
    const { sentinel } = window as any
    const { endpoints } = await sentinel.getSettings()
    await sentinel.setSettings({ endpoints: { ...endpoints, openai: `${origin}/v1` } })
    await sentinel.setKey('openai', 'chave-de-teste')
  }, system.origin)
  // A lista de IAs se renova quando as conexões são verificadas em Configurações.
  await nav('Configurações').click()
  await vi.waitFor(async () => expect(await ui.locator('.settings').innerText()).toContain('OpenAI'))
  await nav('Bugs').click()
  await ui.locator('.bug-list button', { hasText: 'Antigo mudado' }).click()
  await button('Organizar com IA').click()
  await expect.poll(() => ui.getByLabel('Título').inputValue()).toBe('Texto do Claude')
  await button('Voltar ao meu texto').click()
  await ui.getByLabel('IA', { exact: true }).selectOption({ label: 'OpenAI ou compatível, modelo-teste' })
  await button('Organizar com IA').click()
  await expect.poll(() => ui.getByLabel('Título').inputValue()).toBe('Título do modelo')
  expect(system.model).toBe('modelo-teste')
  await button('Voltar ao meu texto').click()
}, 30_000)

it('exclui juntos só os bugs selecionados, depois de uma confirmação com a quantidade', async () => {
  await button('Selecionar').click()
  await ui.getByRole('button', { name: /^Selecionar o grupo Agente/ }).click()
  await ui.getByText('2 selecionados').waitFor()
  await ui.locator('.bug-list button', { hasText: 'Antigo mudado' }).click()
  await ui.getByText('3 selecionados').waitFor()
  await sentinel.uiShot('bugs-selecao')
  // Um bug escondido pelo filtro sai da seleção: ninguém apaga o que não vê.
  await ui.getByLabel('Buscar bugs').fill('Defeito')
  await ui.getByText('2 selecionados').waitFor()
  const remove = ui.getByRole('group', { name: 'Bugs selecionados' }).getByRole('button', { name: 'Excluir' })
  await remove.click()
  await ui.getByText('Excluir os 2 bugs selecionados?').waitFor()
  await button('Cancelar').click()
  expect(saved()).toEqual([4, 3, 2, 1])
  await remove.click()
  await button('Excluir 2 bugs').click()
  await ui.getByText('2 bugs excluídos.').waitFor()
  expect(saved()).toEqual([2, 1])
  expect([1, 2, 3, 4].map((id) => existsSync(join(data, 'evidencias', String(id))))).toEqual([true, true, false, false])
})
