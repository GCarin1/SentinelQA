import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { evidence } from './fixtures'
import { ExampleSystem } from './system'

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const system = new ExampleSystem()
// O agente abre a tela, relata um defeito dela e outro da API e termina. Fora do agente, organiza o texto de um bug.
const sentinel = new TestApp(`
  if (!prompt.includes('<pedido>')) return { title: 'Texto do Claude', description: 'x', severity: 'media' }
  if (prompt.includes('Nenhuma página aberta')) return { mensagem: 'Vou abrir', acoes: [{ acao: 'abrir', url: /http:\\/\\/[\\d.:]+/.exec(prompt)[0] + '/pedidos' }] }
  const requisicao = Number((/Requisição (\\d+): GET [^ ]*api.pedidos/.exec(prompt) || [])[1])
  return { mensagem: 'Pronto', acoes: [], concluido: true, bugs: [
    { titulo: 'Total negativo na tela', descricao: '### Resultado atual\\n- O total é **negativo**', severidade: 'baixa', requisicao: null, elemento: 'Total: R$ -10,00' },
    { titulo: 'Lista de pedidos não carrega', descricao: 'b', severidade: 'alta', requisicao, elemento: null },
  ] }`)
const data = join(sentinel.dir, 'dados')
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const nav = (name: string) => ui.locator('.sidebar .nav', { hasText: new RegExp(`^\\s*${name}(?! manuais)`) })
const groups = () => ui.locator('.bug-list .folder').allInnerTexts().then((all) => all.map((text) => text.replace(/\s+/g, ' ').trim()))
const titles = () => ui.locator('.bug-list .title').allInnerTexts()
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

it('os bugs do agente chegam como novos, e o número na barra lateral cai conforme são abertos', async () => {
  const count = () => nav('Bugs').locator('.count').innerText()
  expect(await nav('Bugs').locator('.count').count()).toBe(0)
  await ui.evaluate((goal) => (window as any).sentinel.startAgent({ goal, context: '', docs: [], mode: 'tarefa', browser: 'embutido', viewport: null, displayId: null, showWindow: true, useLogin: false }), `Explore ${system.origin}/pedidos?chave=valor-da-url`)
  await expect.poll(count, { timeout: 20_000 }).toContain('2')
  await nav('Bugs').click()
  await expect.poll(() => ui.locator('.bug-list .new').count()).toBe(2)
  await sentinel.uiShot('bugs-lista')
  // Só entrar na página não esvazia a fila.
  expect(await count()).toContain('2')
  await sentinel.openItem('Total negativo na tela')
  await expect.poll(count).toContain('1')
  await button('Marcar 1 como visto').click()
  await expect.poll(() => nav('Bugs').locator('.count').count()).toBe(0)
  await button('Fechar o detalhe').click()
}, 40_000)

it('o bug de tela do agente traz a página e o elemento, e o de API traz a chamada', async () => {
  await sentinel.openItem('Total negativo na tela')
  const detail = ui.locator('.bug-detail')
  await detail.getByAltText('Página com o elemento marcado').waitFor()
  await detail.getByRole('button', { name: 'Mostrar: Elemento' }).click()
  // O elemento estava fora da vista: a página rolou até ele, e a imagem é só dele.
  const size = await detail.getByAltText('Elemento', { exact: true }).evaluate((image) => [(image as HTMLImageElement).naturalWidth, (image as HTMLImageElement).naturalHeight])
  expect(size[0]).toBe(260)
  expect(size[1]).toBeLessThan(90)
  expect(await detail.locator('.prose h4').innerText()).toBe('Resultado atual')
  expect(await detail.locator('.prose strong').innerText()).toBe('negativo')
  await sentinel.uiShot('bug-tela')
  await sentinel.openItem('Lista de pedidos não carrega')
  await detail.getByText('banco fora do ar').waitFor()
  expect(await detail.getByRole('button', { name: 'Mostrar: Elemento' }).count()).toBe(0)
  await sentinel.uiShot('bug-api')
})

it('fechar o detalhe devolve a largura à lista e o foco à linha', async () => {
  const width = () => ui.locator('.register-list').evaluate((element) => element.clientWidth)
  const narrow = await width()
  await button('Fechar o detalhe').click()
  await expect.poll(width).toBeGreaterThan(narrow * 2)
  const focused = () => ui.evaluate(() => document.activeElement?.getAttribute('data-row'))
  await expect.poll(focused).toBe('4')
  await ui.keyboard.press('Alt+ArrowDown')
  await ui.locator('.bug-detail').waitFor()
  await expect.poll(focused).toBe('2')
  await ui.keyboard.press('Escape')
  await ui.locator('.bug-detail').waitFor({ state: 'detached' })
  await expect.poll(focused).toBe('2')
})

it('mostra a miniatura do bug de tela e a chamada do bug de API, sem os parâmetros do endereço', async () => {
  const row = (title: string) => ui.locator('.bug-row', { hasText: title })
  expect(await row('Lista de pedidos').locator('.thumb').innerText()).toMatch(/GET\s+500/)
  await expect.poll(() => row('Total negativo').locator('.thumb img').evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(176)
  const list = await ui.locator('.register-list').innerText()
  expect(list).toContain('GET /api/pedidos')
  expect(list).toContain('/pagar')
  for (const parameter of ['valor-da-url', 'abc123', 'xyz987']) expect(await ui.locator('.register').innerHTML()).not.toContain(parameter)
})

it('"Ver os bugs" no agente abre a lista só com os da execução', async () => {
  await nav('Agente').click()
  await button('Ver os bugs').click()
  await expect.poll(titles).toEqual(['Lista de pedidos não carrega', 'Total negativo na tela'])
  await ui.getByText(`Execução: Tarefa em ${new URL(system.origin).host}`).waitFor()
  await button('Mostrar todas as execuções').click()
  await expect.poll(titles).toHaveLength(4)
})

it('começa sem grupos, reúne os bugs da mesma execução e lembra a escolha', async () => {
  const today = new Date().toLocaleDateString('pt-BR')
  expect(await groups()).toEqual([])
  await ui.getByLabel('Agrupar por').selectOption('execucao')
  await expect.poll(groups).toEqual([`Agente: Tarefa em ${new URL(system.origin).host} 2`, `Relatos de ${today} 2`])
  expect(await ui.locator('.register').innerHTML()).not.toContain('valor-da-url')
  await sentinel.uiShot('bugs-grupos')
  await ui.locator('.folder button', { hasText: 'Agente' }).click()
  await expect.poll(titles).toEqual(['Antigo dois', 'Antigo um'])
  await ui.getByLabel('Agrupar por').selectOption('severidade')
  await expect.poll(groups).toEqual(['Alta 1', 'Média 2', 'Baixa 1'])
  await nav('Testes').click()
  await nav('Bugs').click()
  await expect.poll(groups).toHaveLength(3)
  await ui.getByLabel('Agrupar por').selectOption('')
})

it('só salva quando algo mudou e pergunta antes de perder a edição', async () => {
  await nav('Bugs').click()
  await sentinel.openItem('Antigo um')
  await button('Editar').click()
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
  // Mudar a severidade no alto não perde o texto, e salvar não a devolve ao que era.
  await ui.getByLabel('Selecionar o bug 2').click()
  await ui.getByLabel('Severidade do bug').selectOption('critica')
  await ui.getByText('Bug 1: severidade crítica.').waitFor()
  await expect.poll(() => ui.locator('.bug-form select').first().inputValue()).toBe('critica')
  expect(await title.inputValue()).toBe('Antigo mudado ')
  // A seleção da lista é de outros bugs e continua.
  await ui.getByText('1 selecionado', { exact: true }).waitFor()
  await button('Limpar').click()
  await save.click()
  await ui.getByText('Bug 1 atualizado.').waitFor()
  // Depois de salvar, volta à leitura.
  await expect.poll(() => save.count()).toBe(0)
  expect(await ui.getByLabel('Severidade do bug').inputValue()).toBe('critica')
  await ui.getByLabel('Severidade do bug').selectOption('media')
  await ui.getByText('Bug 1: severidade média.').waitFor()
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
  await sentinel.openItem('Antigo mudado')
  await button('Editar').click()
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
  await button('Fechar o detalhe').click()
  await ui.getByLabel('Selecionar o bug 4').click()
  await ui.getByLabel('Selecionar o bug 1').click({ modifiers: ['Shift'] })
  await ui.getByText('3 selecionados').waitFor()
  await ui.getByLabel('Selecionar o bug 3').click()
  await ui.getByText('4 selecionados').waitFor()
  await sentinel.uiShot('bugs-selecao')
  // Um bug escondido pelo filtro sai da seleção: ninguém apaga o que não vê.
  await ui.getByLabel('Buscar bugs').fill('pedidos')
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

it('sem o Jira configurado, o aviso leva às Configurações', async () => {
  await ui.getByLabel('Buscar bugs').fill('')
  await ui.locator('.bug-list button[data-row]').first().click()
  await sentinel.menu('Exportar', 'Enviar para o Jira')
  await ui.locator('.toast').getByRole('button', { name: 'Configurar' }).click()
  await ui.getByRole('group', { name: 'Jira' }).waitFor()
  await ui.locator('.sidebar').getByRole('button', { name: 'Bugs' }).click()
  await button('Fechar o detalhe').click()
})

it('muda o status e exporta de uma vez só os selecionados', async () => {
  await ui.getByLabel('Buscar bugs').fill('')
  await ui.getByLabel('Selecionar o bug 2').click()
  const group = ui.getByRole('group', { name: 'Bugs selecionados' })
  await group.getByRole('button', { name: 'Exportar' }).click()
  await ui.getByText('1 bug exportado em').waitFor()
  expect(readdirSync(sentinel.exports).join()).toMatch(/bug-0002/)
  await group.getByLabel('Mudar o status').selectOption('corrigido')
  await ui.getByText('Bug 2: corrigido.').waitFor()
  const store = new Store(data)
  expect(store.bugs().map(({ id, status }) => [id, status])).toEqual([[2, 'corrigido'], [1, 'aberto']])
  store.close()
  expect(sentinel.errors).toEqual([])
})
