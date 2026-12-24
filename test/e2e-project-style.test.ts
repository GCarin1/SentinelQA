import { readdirSync, readFileSync } from 'node:fs'
import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { presetCss, THEMES } from '../src/shared/themes'
import type { Settings } from '../src/shared/types'
import type { TestCase } from '../src/shared/steps'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const sentinel = new TestApp(`
  const url = /http:\\/\\/[\\d.:]+/.exec(prompt.split('<pedido>')[1])[0]
  return { mensagem: 'Vou conferir a loja.', bugs: [], concluido: true, acoes: [{ acao: 'abrir', url: url + '/agente' }, { acao: 'ver-texto', valor: 'Loja' }],
    teste: { funcionalidade: 'Loja', cenario: 'Mostra a loja', negativo: false } }
`)
const RULE = 'Começa com verbo e diz o resultado esperado'
const PAUSE = '/lento'
const held: ServerResponse[] = []
const server = createServer((request, response) => {
  if (request.url === PAUSE) return void held.push(response)
  response.setHeader('content-type', 'text/html; charset=utf-8').end('<title>Loja</title><h1>Loja</h1><p>3 pedidos</p>')
})
let ui: TestApp['ui']
let origin = ''
const api = <T>(name: string, ...args: unknown[]): Promise<T> =>
  ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const field = (name: string) => ui.getByLabel(name, { exact: true })
const band = () => ui.getByRole('note', { name: 'Ambiente' })
const part = (name: string) => ui.getByRole('group', { name: 'Partes do projeto' }).getByRole('button', { name: new RegExp(`^${name}`) }).click()
const settings = () => api<Settings>('getSettings')
const toTests = () => ui.getByRole('group', { name: 'Testar' }).getByRole('button', { name: 'Testes', exact: true }).click()
const openSettings = async () => {
  await button('Configurações').click()
  await ui.getByRole('navigation', { name: 'Seções das configurações' }).getByRole('button', { name: 'Testes' }).click()
}
/** A mesma tela nos dois tamanhos e em um tema escuro e um claro. */
const look = async (name: string) => {
  if (!process.env['SHOTS_DIR']) return
  for (const [label, id] of [['escuro', 'grafite'], ['claro', 'papel']] as const) {
    await ui.evaluate((css) => {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(css)
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
    }, presetCss(THEMES.find((theme) => theme.id === id)!))
    for (const [width, height] of [[1280, 800], [1024, 640]] as const) {
      await sentinel.app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]!.setContentSize(size[0]!, size[1]!), [width, height])
      await sentinel.uiShot(`${name}-${label}-${width}`)
    }
    await ui.evaluate(() => void (document.adoptedStyleSheets = document.adoptedStyleSheets.slice(0, -1)))
  }
  await sentinel.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 800))
}

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const store = new Store(join(sentinel.dir, 'dados'))
  const add = (name: string, path: string) => store.addTest({ feature: 'Loja', name, viewport: null, steps: [{ action: 'abrir', url: origin + path }, { action: 'ver-texto', value: 'Loja' }] })
  const { id } = add('Mostra os pedidos', '/')
  add('Espera a página', PAUSE)
  // Com a execução que o teste abaixo faz, são 18 de 19: 94,7%. O resultado muda duas vezes.
  for (let run = 0; run < 18; run++)
    store.addRun({ kind: 'teste', title: 'Mostra os pedidos', startedAt: new Date(Date.now() - (30 - run) * 60_000).toISOString(), durationMs: 900, ok: run !== 15, message: run === 15 ? 'Falhou.' : null, connector: null, model: null, costUsd: null, browser: 'chrome', testId: id, environment: '', actions: [] })
  store.saveSettings({ testWatch: false })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
}, 40_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close().catch(() => {})
  server.closeAllConnections()
  server.close()
}, 20_000)

it('guarda as metas e o estilo, e uma regra longa demais diz o motivo', async () => {
  await openSettings()
  await ui.getByLabel('Testes passando, no mínimo').selectOption('95%')
  await ui.getByLabel('Testes instáveis, no máximo').selectOption('Nenhum')
  await vi.waitFor(async () => expect((await settings()).goals).toEqual({ pass: 95, unstable: 0 }))
  const sample = ui.getByRole('list', { name: 'Como fica um teste' })
  await sample.getByText('Dado que').waitFor()
  await ui.getByLabel('Palavras-chave').selectOption('en')
  await sample.getByText('Given').waitFor()
  await field('Etiquetas de todo teste novo').fill('@Regressão, web')
  await field('Regra para o nome do cenário').fill('x'.repeat(201))
  await button('Salvar').click()
  await ui.getByRole('alert').getByText('A regra passa de 200 caracteres.').waitFor()
  expect(await field('Regra para o nome do cenário').evaluate((input) => input === document.activeElement && input.getAttribute('aria-invalid'))).toBe('true')
  await look('estilo-erro')
  await field('Regra para o nome do cenário').fill(RULE)
  await button('Salvar').click()
  await ui.getByText('Estilo salvo. Vale para os próximos testes.').waitFor()
  expect((await settings()).testStyle).toEqual({ keywords: 'en', tags: ['regressão', 'web'], nameRule: RULE })
  expect(await field('Etiquetas de todo teste novo').inputValue()).toBe('regressão, web')
}, 60_000)

it('a cor do ambiente aparece no Navegador e em Testes, com a rede, e editar não a perde', async () => {
  await toTests()
  await part('Dados')
  await button('Criar ambiente').click()
  await field('Nome do ambiente').fill('Produção')
  await field('Endereço do site').fill(origin)
  await ui.getByRole('group', { name: 'Cor' }).getByLabel('Vinho').check()
  await look('ambiente')
  await button('Salvar ambiente').click()
  await button('Editar ambiente').click()
  expect(await ui.getByRole('group', { name: 'Cor' }).getByLabel('Vinho').isChecked()).toBe(true)
  await field('Nome do ambiente').fill('Produção da loja')
  await button('Salvar ambiente').click()
  await vi.waitFor(async () => expect((await settings()).environments).toMatchObject([{ name: 'Produção da loja', color: 'vinho' }]))
  await look('dados')

  await part('Testes')
  expect(await band().count()).toBe(0)
  await api('setSettings', { network: '3g' })
  await sentinel.runOptions()
  await ui.locator('.run-options').getByLabel('Ambiente').selectOption('Produção da loja')
  await ui.keyboard.press('Escape')
  await band().getByText('Os testes rodam em Produção da loja, com 3G').waitFor()
  await sentinel.openItem('Mostra os pedidos')
  await ui.locator('.steps').getByText('Feature').waitFor()
  await ui.locator('.steps b', { hasText: 'Given' }).waitFor()
  await look('testes')

  await button('Navegador').click()
  await field('Endereço').fill(origin)
  await field('Endereço').press('Enter')
  await band().getByText('Produção da loja', { exact: true }).waitFor()
  await look('navegador')
}, 90_000)

it('durante a execução, a faixa mostra o ambiente com que ela começou', async () => {
  await toTests()
  await sentinel.openItem('Espera a página')
  await button('Executar').click()
  await vi.waitFor(() => expect(held).toHaveLength(1), 15_000)
  await band().getByText('Executando em Produção da loja, com 3G').waitFor()
  // Trocar o ambiente agora só vale para a próxima execução.
  await sentinel.runOptions()
  await ui.locator('.run-options').getByLabel('Ambiente').selectOption('')
  await vi.waitFor(async () => expect((await settings()).environment).toBe(''))
  await ui.keyboard.press('Escape')
  await band().getByText('Executando em Produção da loja, com 3G').waitFor()
  held.splice(0).forEach((response) => response.setHeader('content-type', 'text/html; charset=utf-8').end('<h1>Loja</h1>'))
  await vi.waitFor(async () => expect((await api<TestCase[]>('listTests')).find(({ name }) => name === 'Espera a página')!.lastRun?.ok).toBe(true), 15_000)
  await band().getByText('Os testes rodam com 3G').waitFor()
  await api('setSettings', { network: '' })
  await sentinel.runOptions()
  await ui.locator('.run-options').getByLabel('Ambiente').selectOption('Produção da loja')
  await ui.keyboard.press('Escape')
  await band().getByText('Os testes rodam em Produção da loja', { exact: true }).waitFor()
}, 60_000)

it('um teste novo já vem com as etiquetas, que dá para tirar, e com a regra do nome', async () => {
  await button('Criar teste').click()
  await ui.locator(':popover-open').getByRole('menuitem', { name: 'Montar passos' }).click()
  expect(await field('Etiquetas').inputValue()).toBe('regressão, web')
  await ui.getByText(`Regra do nome: ${RULE}`).waitFor()
  await look('construtor')
  await button('Navegador').click()
  await button('Gravar teste').click()
  const panel = ui.getByRole('complementary', { name: 'Gravação' })
  await panel.locator('.steps b', { hasText: 'Given' }).waitFor()
  await panel.getByText(`Regra do nome: ${RULE}`).waitFor()
  expect(await panel.getByLabel('Etiquetas').inputValue()).toBe('regressão, web')
  await look('gravacao')
  await panel.getByLabel('Etiquetas').fill('web')
  await sentinel.app.evaluate(async ({ webContents }, address) => {
    const page = webContents.getAllWebContents().find((item) => item.getURL().startsWith(address))!
    await page.executeJavaScript(`document.querySelector('h1').dispatchEvent(new MouseEvent('click', { bubbles: true }))`, true)
  }, origin)
  await button('Verificar elemento').click()
  await vi.waitFor(async () => {
    await sentinel.app.evaluate(async ({ webContents }, address) => {
      const page = webContents.getAllWebContents().find((item) => item.getURL().startsWith(address))!
      page.sendInputEvent({ type: 'mouseDown', x: 40, y: 40, button: 'left', clickCount: 1 })
      page.sendInputEvent({ type: 'mouseUp', x: 40, y: 40, button: 'left', clickCount: 1 })
    }, origin)
    expect(await panel.locator('.steps li').count()).toBeGreaterThan(1)
  }, 10_000)
  await panel.getByLabel('Funcionalidade').fill('Loja')
  await panel.getByLabel('Cenário').fill('Mostra o título')
  await panel.getByRole('button', { name: 'Salvar teste' }).click()
  await vi.waitFor(async () => expect((await api<TestCase[]>('listTests')).find(({ name }) => name === 'Mostra o título')?.tags).toEqual(['web']))
}, 90_000)

it('a Observabilidade compara com as metas e leva aos instáveis', async () => {
  await button('Observabilidade').click()
  const tiles = ui.locator('.tiles')
  await tiles.getByText('Abaixo da meta').waitFor()
  await tiles.getByText('Meta: 95%').waitFor()
  expect(await tiles.locator('dd').first().innerText()).toBe('94,7%')
  await ui.getByText('A meta é nenhum.').waitFor()
  await look('observabilidade')
  await tiles.getByRole('button', { name: '1 instável, acima da meta' }).click()
  expect(await ui.evaluate(() => document.activeElement?.textContent)).toBe('Saúde dos testes')
}, 40_000)

it('o agente segue a regra, mostra o ambiente e salva com as etiquetas', async () => {
  await button('Agente').click()
  await field('Pedido ao agente').fill(`Confira a loja em ${origin}`)
  await sentinel.unfold('.agent-options.agent-browser')
  await ui.locator('.agent-options.agent-browser select').first().selectOption('chrome')
  await button('Iniciar agente').click()
  await vi.waitFor(async () => expect((await api<TestCase[]>('listTests')).find(({ name }) => name === 'Mostra a loja')?.tags).toEqual(['regressão', 'web']), 25_000)
  expect(readFileSync(join(sentinel.dir, 'pedidos.txt'), 'utf8')).toContain(`segue esta regra: ${RULE}`)
  await ui.locator('.agent-grid small', { hasText: /Produção da loja, .*Chrome/ }).waitFor()
  expect(await ui.locator('.agent-grid .env-dot').count()).toBe(1)
  await look('agente')
}, 60_000)

it('com um projeto aberto, trocar o idioma pergunta antes de regravar os arquivos', async () => {
  const dir = join(sentinel.dir, 'loja')
  // O agente do teste anterior ainda pode estar terminando.
  await vi.waitFor(() => api('createProject', { name: 'Loja', dir, site: '', copy: true, login: null, workflow: false }), { timeout: 15_000, interval: 300 })
  const features = () =>
    readdirSync(join(dir, 'features'), { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.feature'))
      .map((file) => readFileSync(join(dir, 'features', file), 'utf8').split('\n')[0])
  expect(new Set(features())).toEqual(new Set(['# language: en']))
  await openSettings()
  await ui.getByText('Vale para o projeto Loja e vai para a pasta dele.').first().waitFor()
  await ui.getByLabel('Palavras-chave').selectOption('pt')
  const dialog = ui.getByRole('dialog')
  await dialog.getByText('Regravar os testes em português?').waitFor()
  await dialog.getByText(`${features().length} arquivos .feature do projeto Loja mudam e aparecem em Versões.`).waitFor()
  await look('regravar')
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await vi.waitFor(async () => expect(await ui.getByLabel('Palavras-chave').inputValue()).toBe('en'))
  expect((await settings()).testStyle.keywords).toBe('en')
  await vi.waitFor(async () => expect(await ui.getByLabel('Palavras-chave').isEnabled()).toBe(true))
  await ui.getByLabel('Palavras-chave').selectOption('pt')
  await dialog.getByRole('button', { name: 'Regravar' }).click()
  await vi.waitFor(() => expect(new Set(features())).toEqual(new Set(['# language: pt'])))
  expect(JSON.parse(readFileSync(join(dir, '.sentinelqa/preferencias.json'), 'utf8'))).toEqual({ etiquetas: ['regressão', 'web'], regraDoNome: RULE, metaDeAprovacao: 95, metaDeInstaveis: 0 })
  expect(sentinel.errors).toEqual([])
}, 60_000)
