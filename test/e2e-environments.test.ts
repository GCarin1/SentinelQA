import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { ExampleSystem } from './system'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

// Em produção, o botão "Entrar" ainda se chama "Acessar".
const staging = new ExampleSystem()
const production = new ExampleSystem()
production.changed = true
const sentinel = new TestApp('return {}')
const reportFile = join(sentinel.dir, 'relatorio.html')
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const part = (name: 'Testes' | 'Dados') => ui.getByRole('group', { name: 'Partes do projeto' }).getByRole('button', { name: new RegExp(`^${name}`) }).click()
const toTests = async () => {
  await button('Testes').click()
  await part('Testes')
}
/** Os ambientes ficam em Testes, Dados. Configurações só leva até lá. */
const openData = async () => {
  await button('Configurações').click()
  await ui.getByRole('navigation', { name: 'Seções das configurações' }).getByRole('button', { name: 'Testes' }).click()
  await button('Abrir os dados dos testes').click()
}
const place = (name: string) => ui.getByRole('list', { name: 'Onde o dado vale' }).getByRole('button', { name: new RegExp(`^${name}`) })
const runTest = async (outcome: string, total: number) => {
  await button('Executar').click()
  await ui.getByText(new RegExp(`^Últimas execuções: \\d+ de ${total} `)).waitFor({ timeout: 15_000 })
  await vi.waitFor(async () => expect(await ui.locator('.bug-list .badge').innerText()).toContain(outcome))
}

beforeAll(async () => {
  await Promise.all([staging.start(), production.start()])
  const store = new Store(join(sentinel.dir, 'dados'))
  store.addTest({ feature: 'Acesso', name: 'Mostra o botão', viewport: null, steps: [{ action: 'abrir', url: `${staging.origin}/login` }, { action: 'ver-texto', value: 'Entrar' }] })
  store.saveSettings({ testBrowser: 'chrome', testWindow: false })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await sentinel.app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
  }, reportFile)
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  staging.stop()
  production.stop()
}, 20_000)

it('cadastra os ambientes e recusa um endereço com caminho', async () => {
  await openData()
  const add = async (name: string, site: string) => {
    if (!(await ui.getByRole('form', { name: 'Novo ambiente' }).count())) await button('Criar ambiente').click()
    await ui.getByLabel('Nome do ambiente').fill(name)
    await ui.getByLabel('Endereço do site').fill(site)
    await button('Salvar ambiente').click()
  }
  await add('Homologação', `${staging.origin}/login`)
  await ui.getByText('informe só o endereço do servidor, sem caminho.').waitFor()
  await add('Homologação', staging.origin)
  await place('Homologação').waitFor()
  await vi.waitFor(async () => expect(await ui.getByRole('form', { name: 'Novo ambiente' }).count()).toBe(0))
  await add('Produção', production.origin)
  await place('Produção').scrollIntoViewIfNeeded()
  await sentinel.uiShot('ambientes')
})

it('executa o mesmo teste em outro ambiente e mostra a tela da falha', async () => {
  await toTests()
  await sentinel.openItem('Mostra o botão')
  await runTest('Passou', 1)
  await sentinel.runOptions()
  await ui.getByLabel('Ambiente').selectOption('Produção')
  await runTest('Falhou', 2)
  await ui.getByText(/no Chrome, em Produção/).waitFor()
  const shot = ui.getByAltText('Tela no momento da falha')
  await vi.waitFor(async () => expect(await shot.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(300))
  // O teste salvo continua com o endereço original, e falhar só em produção não é instabilidade.
  await ui.getByText(`Dado que abro "${staging.origin}/login"`).waitFor()
  expect(await ui.locator('.bug-list, .detail-head').getByText('instável').count()).toBe(0)
  await sentinel.uiShot('falha-com-tela')
  await button('Relatório').click()
  await ui.getByText('Relatório salvo em').waitFor()
  expect(readFileSync(reportFile, 'utf8')).toMatch(/Chrome, Produção[\s\S]*src="data:image\/jpeg;base64,\/9j/)
})

it('aponta como instável o que alterna no mesmo ambiente', async () => {
  production.changed = false
  await runTest('Passou', 3)
  expect(await ui.getByAltText('Tela no momento da falha').count()).toBe(0)
  production.changed = true
  await runTest('Falhou, instável', 4)
  await ui.getByText('o resultado mudou 2 vezes').waitFor()
  await ui.locator('.test-history').scrollIntoViewIfNeeded()
  await ui.locator('.test-history li').last().scrollIntoViewIfNeeded()
  await sentinel.uiShot('instavel')
})

it('guarda também a tela do navegador embutido', async () => {
  await sentinel.runOptions()
  await ui.locator('.run-options label', { hasText: /^Navegador/ }).locator('select').selectOption('embutido')
  await ui.keyboard.press('Escape')
  await runTest('Falhou', 5)
  await ui.getByText(/no Navegador embutido, em Produção|no Embutido, em Produção/).waitFor()
  await vi.waitFor(async () => expect(await ui.getByAltText('Tela no momento da falha').evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(300))
})

it('excluir o ambiente em uso volta aos endereços gravados', async () => {
  await openData()
  await place('Produção').click()
  await button('Excluir ambiente Produção').click()
  await ui.getByRole('dialog').getByRole('button', { name: 'Excluir ambiente', exact: true }).click()
  await vi.waitFor(async () => expect(await place('Produção').count()).toBe(0))
  await toTests()
  expect(await ui.locator('.run-options').getByLabel('Ambiente').inputValue()).toBe('')
  await runTest('Passou', 6)
  expect(sentinel.errors).toEqual([])
})
