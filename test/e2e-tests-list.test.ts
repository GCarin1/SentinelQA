import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { Store } from '../src/main/store'
import type { TestCase } from '../src/shared/steps'
import { TestApp } from './app'
import { evidence } from './fixtures'
import { ExampleSystem } from './system'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const system = new ExampleSystem()
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const titles = () => ui.locator('.bug-list .title').allInnerTexts()
const tests = () => ui.evaluate(() => (window as any).sentinel.listTests()) as Promise<TestCase[]>
const row = (name: string) => ui.locator('.test-row', { hasText: name })

beforeAll(async () => {
  await system.start()
  const store = new Store(join(sentinel.dir, 'dados'))
  const add = (name: string, folder: string, value: string) =>
    store.addTest({ feature: 'Acesso', name, folder, viewport: null, steps: [{ action: 'abrir', url: `${system.origin}/login` }, { action: 'ver-texto', value }] })
  add('Campo de e-mail', 'Login', 'E-mail')
  add('Botão de entrada', 'Login', 'Texto que não existe')
  add('Ainda sem execução', '', 'Senha')
  const test = { id: 2, name: 'Botão de entrada', feature: 'Acesso', steps: [], message: 'Falhou', environment: '', example: null }
  store.addBug({ evidence: { ...evidence, request: null, test }, images: [] }, { title: 'Botão com nome errado', description: 'd', severity: 'alta' }, { unseen: false })
  store.saveSettings({ testBrowser: 'chrome', testWindow: false })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await button('Testes').click()
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  system.stop()
}, 20_000)

it('em cada pasta, o que falhou vem primeiro, com as últimas execuções e os bugs ligados', async () => {
  await button('Executar a pasta Login').click()
  const summary = ui.getByRole('status', { name: 'Resultado da execução em grupo' })
  await summary.getByText('1 de 2 falhou: Botão de entrada.').waitFor({ timeout: 20_000 })
  // Com a lista à vista, o resumo não se repete no aviso, e continua ao voltar de outra página.
  expect(await ui.locator('.toast[data-open=true]').count()).toBe(0)
  await button('Bugs').click()
  await button('Testes').click()
  await summary.getByRole('button', { name: 'Ver o que falhou' }).click()
  await expect.poll(titles).toEqual(['Botão de entrada'])
  await ui.getByRole('group', { name: 'Resultado' }).getByRole('button', { name: 'Todos 3' }).click()
  await summary.getByRole('button', { name: 'Fechar o resultado' }).click()
  await summary.waitFor({ state: 'detached' })
  await expect.poll(titles).toEqual(['Botão de entrada', 'Campo de e-mail', 'Ainda sem execução'])
  await expect.poll(() => row('Botão de entrada').locator('.spark .erro').count()).toBe(1)
  expect(await row('Botão de entrada').innerText()).toContain('1 bug')
  expect(await row('Campo de e-mail').locator('.spark .ok').count()).toBe(1)
  // Nada é aberto sem a pessoa pedir.
  expect(await ui.locator('.bug-detail').count()).toBe(0)
  await sentinel.uiShot('testes-lista')
  await ui.getByRole('group', { name: 'Resultado' }).getByRole('button', { name: 'Falhou 1' }).click()
  await expect.poll(titles).toEqual(['Botão de entrada'])
  await ui.getByRole('group', { name: 'Resultado' }).getByRole('button', { name: 'Todos 3' }).click()
}, 40_000)

it('etiqueta e exporta só os selecionados', async () => {
  await ui.getByLabel('Selecionar o grupo Login').click()
  const group = ui.getByRole('group', { name: 'Testes selecionados' })
  await group.getByText('2 selecionados').waitFor()
  await sentinel.uiShot('testes-lote')
  await group.getByRole('button', { name: 'Exportar' }).click()
  await button('Escolher a pasta').click()
  await ui.getByText('2 testes exportados em').waitFor()
  expect(readdirSync(sentinel.exports, { recursive: true }).filter((file) => String(file).endsWith('.feature'))).toHaveLength(2)
  await group.getByRole('button', { name: 'Etiquetar' }).click()
  await group.getByLabel('Etiquetas').fill('Fumaça, regressão')
  await group.getByRole('button', { name: 'Acrescentar etiquetas' }).click()
  await expect.poll(async () => (await tests()).map(({ id, tags }) => [id, tags ?? []]).sort()).toEqual([[1, ['fumaça', 'regressão']], [2, ['fumaça', 'regressão']], [3, []]])
  await expect.poll(() => group.count()).toBe(0)
})

it('exporta os testes listados em outra linguagem e lembra a escolha', async () => {
  await button('Exportar automação').click()
  const dialog = ui.getByRole('dialog', { name: 'Exportar 3 testes' })
  await dialog.getByRole('radio', { name: /^Ruby com Selenium/ }).check()
  await sentinel.uiShot('exportar-linguagem')
  await dialog.getByRole('button', { name: 'Escolher a pasta' }).click()
  await ui.getByText('3 testes exportados em').waitFor()
  expect(readdirSync(join(sentinel.exports, 'automacao-selenium-ruby', 'spec')).sort()).toEqual(['ainda_sem_execucao_spec.rb', 'botao_de_entrada_spec.rb', 'campo_de_e_mail_spec.rb', 'spec_helper.rb'])
  await button('Exportar automação').click()
  expect(await dialog.getByRole('radio', { name: /^Ruby/ }).isChecked()).toBe(true)
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await dialog.waitFor({ state: 'detached' })
})

it('mostra o que a ferramenta não faz e, sem poder gravar, diz o motivo', async () => {
  await ui.evaluate(() => (window as any).sentinel.saveTest({ id: 3, feature: 'Acesso', name: 'Ainda sem execução', folder: '', tags: [], covers: [], examples: null, steps: [{ action: 'abrir', url: 'https://loja.exemplo/' }, { action: 'ver-seguranca', impact: 'serio' }] }))
  const folder = (to: string) => sentinel.app.evaluate(({ dialog }, place) => void (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [place] })), to)
  await folder('/dev/null')
  await button('Exportar automação').click()
  await ui.getByRole('radio', { name: /^Robot Framework/ }).check()
  await button('Escolher a pasta').click()
  expect(await ui.getByRole('dialog').getByRole('alert').innerText()).toMatch(/^Não .*\/dev\/null/)
  await folder(sentinel.exports)
  await button('Escolher a pasta').click()
  const result = ui.getByRole('dialog', { name: '3 testes em Robot Framework' })
  expect(await result.innerText()).toMatch(/Saíram, mas são pulados\s+Ainda sem execução\s+O teste verifica segurança/)
  await button('Fechar').click()
})

it('abre o teste ao lado da lista, relata a falha e volta à largura toda', async () => {
  await sentinel.openItem('Botão de entrada')
  await ui.getByRole('heading', { name: 'Botão de entrada' }).waitFor()
  await sentinel.uiShot('teste-aberto')
  await button('Relatar outro bug').click()
  await ui.locator('.report').getByRole('button', { name: 'Descartar relato' }).waitFor()
  await sentinel.uiShot('teste-relato')
  await ui.locator('.report').getByRole('button', { name: 'Descartar relato' }).click()
  await ui.locator('.bug-detail').getByRole('heading').first().click()
  await ui.keyboard.press('Escape')
  await ui.locator('.bug-detail').waitFor({ state: 'detached' })
  expect(sentinel.errors).toEqual([])
})
