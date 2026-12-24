import { writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'
const sentinel = new TestApp(`return { mensagem: 'Pronto.', acoes: [], concluido: true }`)
let ui: TestApp['ui']
let server: Server
let origin = ''
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const css = () => ui.getByLabel('CSS do tema', { exact: true })
const background = () => ui.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
const appearance = async () => {
  await button('Configurações').click()
  await button('Aparência').click()
  await ui.getByRole('heading', { name: 'Aparência' }).waitFor()
}
const WHITE = 'rgb(255, 255, 255)'
const GRAPHITE = 'rgb(23, 24, 26)'

beforeAll(async () => {
  server = createServer((_request, response) => response.setHeader('content-type', 'text/html').end('<style>:root{color-scheme:light dark}</style><h1>Carrinho</h1>')).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
}, 40_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close().catch(() => {})
  server.close()
}, 20_000)

it('troca o tema na hora e abre com ele na próxima vez', async () => {
  expect(await background()).toBe(GRAPHITE)
  await appearance()
  await sentinel.uiShot('temas-grafite')
  await ui.getByRole('radio', { name: /^Claro/ }).click()
  await vi.waitFor(async () => expect(await background()).toBe(WHITE))
  expect(await ui.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('light')
  await sentinel.uiShot('temas-claro')
  await sentinel.app.close()
  await sentinel.launch()
  ui = sentinel.ui
  expect(await background()).toBe(WHITE)
  expect(await sentinel.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.getBackgroundColor())).toBe('#FFFFFF')
}, 40_000)

it('segue o modo claro ou escuro do computador', async () => {
  await appearance()
  await ui.getByRole('radio', { name: /^Como o computador/ }).click()
  await ui.emulateMedia({ colorScheme: 'dark' })
  await vi.waitFor(async () => expect(await background()).toBe(GRAPHITE))
  await ui.emulateMedia({ colorScheme: 'light' })
  await vi.waitFor(async () => expect(await background()).toBe(WHITE))
  await ui.emulateMedia({ colorScheme: null })
})

it('cria um tema pela cor e pelo CSS, com o resultado antes de salvar', async () => {
  await ui.getByRole('radio', { name: /^Grafite/ }).click()
  await button('Criar tema').click()
  await ui.getByLabel('Nome do tema').fill('Do time')
  await ui.getByLabel('Fundo', { exact: true }).fill('#102030')
  await vi.waitFor(async () => expect(await background()).toBe('rgb(16, 32, 48)'))
  expect(await css().inputValue()).toContain('--bg: #102030; /* Fundo */')
  await css().fill(`${await css().inputValue()}\n.brand span { letter-spacing: 3px; }\n@import url("${origin}/fora.css");`)
  await vi.waitFor(async () => expect(await ui.evaluate(() => getComputedStyle(document.querySelector('.brand span')!).letterSpacing)).toBe('3px'))
  await sentinel.uiShot('temas-editor')
  // Nada foi guardado ainda.
  expect((await api<{ themes: unknown[] }>('getSettings')).themes).toEqual([])
  await button('Salvar tema').click()
  await ui.getByRole('radio', { name: 'Do time' }).waitFor()
  expect(await ui.getByRole('radio', { name: 'Do time' }).isChecked()).toBe(true)
  expect(await background()).toBe('rgb(16, 32, 48)')
})

it('avisa sobre texto ilegível, e sair sem salvar devolve as cores', async () => {
  await button('Editar Do time').click()
  await ui.getByLabel('Texto', { exact: true }).fill('#203040')
  await ui.getByText(/^Texto sobre Fundo: contraste/).waitFor()
  await css().fill('isto não é css')
  await ui.getByText('Nenhuma regra de CSS foi reconhecida.').waitFor()
  await ui.locator('.sidebar').getByRole('button', { name: 'Bugs', exact: true }).click()
  await ui.locator('dialog[open]').getByText('Sair sem salvar o tema?').waitFor()
  await ui.locator('dialog[open]').getByRole('button', { name: 'Sair sem salvar' }).click()
  await vi.waitFor(async () => expect(await background()).toBe('rgb(16, 32, 48)'))
})

it('abre e salva o CSS em arquivo, e recusa um nome repetido', async () => {
  await appearance()
  await button('Criar tema').click()
  const file = join(sentinel.dir, 'tema.css')
  writeFileSync(file, ':root { --bg: rgb(1 2 3); }')
  await ui.getByLabel('Arquivo CSS do tema').setInputFiles(file)
  await vi.waitFor(async () => expect(await background()).toBe('rgb(1, 2, 3)'))
  expect(await ui.getByLabel('Fundo', { exact: true }).inputValue()).toBe('#010203')
  await ui.getByLabel('Nome do tema').fill('do time')
  await button('Salvar tema').click()
  await ui.getByRole('alert').getByText('Já existe um tema chamado do time.').waitFor()
  await button('Cancelar').click()
  await ui.locator('dialog[open]').getByRole('button', { name: 'Sair sem salvar' }).click()
  await ui.getByLabel('Nome do tema').waitFor({ state: 'detached' })
})

it('um CSS que esconde tudo tem saída pelo teclado', async () => {
  const { themes } = await api<{ themes: { css: string }[] }>('getSettings')
  await button('Editar Do time').click()
  await css().fill('body { display: none }')
  await vi.waitFor(async () => expect(await ui.locator('.sidebar').isVisible()).toBe(false))
  await ui.keyboard.press('Control+Alt+Digit0')
  await vi.waitFor(async () => expect(await ui.locator('.sidebar').isVisible()).toBe(true))
  await vi.waitFor(async () => expect(await background()).toBe(GRAPHITE))
  expect((await api<{ themes: unknown[] }>('getSettings')).themes).toEqual(themes)
  // O que foi escrito continua no editor, e a próxima mudança volta a aparecer.
  await ui.getByText(/^A prévia parou/).waitFor()
  await css().fill(':root { --bg: #010203 }')
  await vi.waitFor(async () => expect(await background()).toBe('rgb(1, 2, 3)'))
  await button('Cancelar').click()
  await ui.locator('dialog[open]').getByRole('button', { name: 'Sair sem salvar' }).click()
})

it('se a gravação falha, o editor continua aberto com o motivo, e o foco volta a quem o abriu', async () => {
  const focused = () => ui.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim())
  await button('Editar Do time').click()
  await vi.waitFor(async () => expect(await ui.getByLabel('Nome do tema').evaluate((field) => field === document.activeElement)).toBe(true))
  await ui.getByLabel('Nome do tema').fill('Do time 2')
  await sentinel.app.evaluate(({ ipcMain }) => {
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, unknown> })._invokeHandlers
    const name = [...handlers.keys()].find((key) => /setSettings$/.test(key))!
    const kept = handlers.get(name)
    handlers.set(name, () => {
      handlers.set(name, kept)
      throw new Error('Disco cheio.')
    })
  })
  await button('Salvar tema').click()
  await ui.getByRole('alert').getByText(/Disco cheio/).waitFor()
  await ui.getByLabel('Nome do tema').fill('Do time')
  await button('Cancelar').click()
  await vi.waitFor(async () => expect(await focused()).toBe('Editar Do time'))
})

it('excluir o tema em uso volta ao padrão de que ele partiu, e o site testado não muda com o tema', async () => {
  await ui.getByRole('radio', { name: 'Do time' }).click()
  await vi.waitFor(async () => expect(await background()).toBe('rgb(16, 32, 48)'))
  await button('Excluir Do time').click()
  await ui.locator('dialog[open]').getByRole('button', { name: 'Excluir' }).click()
  await vi.waitFor(async () => expect(await background()).toBe(GRAPHITE))
  const scheme = () => sentinel.app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)
  await ui.getByRole('radio', { name: /^Papel/ }).click()
  expect(await scheme()).toBe('system')
  expect(sentinel.errors).toEqual([])
})
