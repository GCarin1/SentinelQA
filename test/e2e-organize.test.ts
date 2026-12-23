import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import type { TestCase } from '../src/shared/steps'
import { TestApp } from './app'
import { ExampleSystem } from './system'

const system = new ExampleSystem()
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const go = (name: string) => ui.getByRole('button', { name, exact: true }).click()
const tests = () => ui.evaluate(() => (window as any).sentinel.listTests()) as Promise<TestCase[]>
const dialog = () => ui.getByRole('dialog')
const open = (name: string) => sentinel.openItem(name)

beforeAll(async () => {
  await system.start()
  const store = new Store(join(sentinel.dir, 'dados'))
  const add = (feature: string, name: string, text: string) =>
    store.addTest({ feature, name, viewport: null, steps: [{ action: 'abrir', url: `${system.origin}/login` }, { action: 'ver-texto', value: text }, { action: 'ver-url', value: '/login' }] })
  add('Acesso', 'Tela de acesso', 'E-mail')
  add('Acesso', 'Perfil do acesso', 'Perfil')
  add('Pedidos', 'Lista de pedidos', 'E-mail')
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await go('Testes')
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  system.stop()
}, 20_000)

it('volta da edição sem salvar, com pergunta só quando algo mudou', async () => {
  await open('Tela de acesso')
  await go('Editar passos')
  expect(await ui.getByRole('button', { name: 'Salvar teste' }).isDisabled()).toBe(true)
  await go('Voltar aos testes')
  await ui.getByRole('button', { name: 'Editar passos' }).waitFor()

  await go('Editar passos')
  await sentinel.openStep('vejo o texto')
  await ui.getByLabel('Texto que aparece').fill('Senha')
  // O código mostra o que está escrito, e voltar aos passos não perde a edição.
  await go('Ver código')
  await vi.waitFor(async () => expect(await ui.locator('pre.code').innerText()).toContain('Senha'))
  await go('Ver passos')
  expect(await ui.getByLabel('Texto que aparece').inputValue()).toBe('Senha')
  sentinel.shot('edicao')

  // Trocar de página também pergunta.
  for (const leave of [() => go('Voltar aos testes'), () => go('Bugs')]) {
    await leave()
    await dialog().getByText('Sair sem salvar o teste?').waitFor()
    await dialog().getByRole('button', { name: 'Cancelar' }).click()
    expect(await ui.getByLabel('Texto que aparece').inputValue()).toBe('Senha')
  }
  await go('Voltar aos testes')
  await dialog().getByRole('button', { name: 'Sair sem salvar' }).click()
  await ui.getByRole('button', { name: 'Editar passos' }).waitFor()
  expect((await tests()).find(({ id }) => id === 1)!.steps[1]).toMatchObject({ value: 'E-mail' })
})

it('executar durante a edição salva antes', async () => {
  await go('Editar passos')
  await sentinel.openStep('vejo o texto')
  await ui.getByLabel('Texto que aparece').fill('Senha')
  await go('Salvar e executar')
  await ui.locator('.detail-head').getByText('Passou', { exact: true }).waitFor()
  expect((await tests()).find(({ id }) => id === 1)).toMatchObject({ steps: [{}, { value: 'Senha' }, {}], lastRun: { ok: true } })
})

it('mostra o teste no navegador embutido quando a pessoa quer ver, e volta ao fim', async () => {
  const shown = () =>
    sentinel.app.evaluate(({ BrowserWindow }) => {
      const { children } = BrowserWindow.getAllWindows()[0]!.contentView
      return children.some((view) => (view as any).webContents?.getURL().includes('/login') && view.getVisible() && view.getBounds().x >= 0 && view.getBounds().width > 200)
    })
  await go('Executar')
  await ui.locator('.detail-head').getByText('Executando').waitFor()
  expect(await ui.getByRole('status', { name: 'Teste em execução' }).count()).toBe(0)
  await ui.locator('.detail-head').getByText('Passou', { exact: true }).waitFor()

  await sentinel.runOptions()
  await ui.getByLabel('Exibição').selectOption('Mostrar na tela')
  await go('Executar')
  const bar = ui.getByRole('status', { name: 'Teste em execução' })
  await bar.getByText('Tela de acesso').waitFor()
  await bar.getByText('passo 2 de 3').waitFor()
  expect(await shown()).toBe(true)
  sentinel.shot('assistir')
  await ui.locator('.detail-head').getByText('Passou', { exact: true }).waitFor()
  expect(await bar.count()).toBe(0)
  await sentinel.runOptions()
  await ui.getByLabel('Exibição').selectOption('Em segundo plano')
  await ui.keyboard.press('Escape')
})

it('move os testes marcados para uma pasta e executa só os dela', async () => {
  await ui.getByLabel('Selecionar o teste 1').click()
  await ui.getByLabel('Selecionar o teste 3').click()
  const group = ui.getByRole('group', { name: 'Testes selecionados' })
  await group.getByText('2 selecionados').waitFor()
  await group.getByRole('button', { name: 'Mover' }).click()
  await group.getByLabel('Pasta').fill(' Loja / Compras ')
  await group.getByRole('button', { name: 'Mover' }).click()
  await ui.locator('.folder').getByText('Loja/Compras').waitFor()
  await ui.locator('.folder').getByText('Sem pasta').waitFor()
  sentinel.shot('pastas')
  expect((await tests()).map(({ id, folder }) => [id, folder]).sort()).toEqual([[1, 'Loja/Compras'], [2, ''], [3, 'Loja/Compras']])

  await go('Executar a pasta Loja/Compras')
  await ui.getByText(/2 testes passaram|2 passaram/).waitFor()
  expect((await tests()).find(({ id }) => id === 2)!.lastRun).toBeNull()

  // Fechar a pasta esconde só os testes dela.
  await ui.locator('.folder').getByRole('button', { name: /^Loja\/Compras/ }).click()
  await vi.waitFor(async () => expect(await ui.locator('.bug-list').getByText('Lista de pedidos').count()).toBe(0))
  expect(await ui.locator('.bug-list').getByText('Perfil do acesso').count()).toBe(1)
  await ui.locator('.folder').getByRole('button', { name: /^Loja\/Compras/ }).click()
})

it('exclui os testes marcados depois de perguntar', async () => {
  await ui.getByLabel('Selecionar o teste 2').click()
  await ui.getByRole('group', { name: 'Testes selecionados' }).getByRole('button', { name: 'Excluir' }).click()
  await dialog().getByRole('button', { name: 'Excluir', exact: true }).click()
  await ui.getByText('Teste excluído.').waitFor()
  expect((await tests()).map(({ id }) => id).sort()).toEqual([1, 3])
})

it('avisa no alto da janela quando há versão nova, sem cobrir o site', async () => {
  const update = (state: object) =>
    sentinel.app.evaluate(({ BrowserWindow }, payload) => BrowserWindow.getAllWindows()[0]!.webContents.send('event:update', { percent: 0, message: null, ...payload }), state)
  await go('Navegador')
  await update({ status: 'disponivel', version: '9.9.9' })
  const bar = ui.getByRole('status', { name: 'Atualização' })
  await bar.getByText('A versão 9.9.9').waitFor()
  await bar.getByRole('button', { name: 'Atualizar' }).waitFor()
  const [barBox, stage] = await Promise.all([bar.boundingBox(), ui.locator('.stage').boundingBox()])
  expect(stage!.y).toBeGreaterThanOrEqual(barBox!.y + barBox!.height)
  sentinel.shot('atualizacao')
  await bar.getByRole('button', { name: 'Depois' }).click()
  expect(await bar.count()).toBe(0)
  await go('Configurações')
  await go('Sobre')
  await ui.getByText('A versão 9.9.9 está disponível.').waitFor()
  await ui.getByRole('button', { name: 'Procurar nova versão' }).waitFor()
  sentinel.shot('sobre')
  expect(sentinel.errors).toEqual([])
})
