import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { ExampleSystem } from './system'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const system = new ExampleSystem()
const sentinel = new TestApp('return {}')
const saved = join(sentinel.dir, 'falha.webm')
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })

beforeAll(async () => {
  await system.start()
  // Pasta vazia: o aplicativo baixa o gravador da internet, como no computador do usuário.
  process.env['PLAYWRIGHT_BROWSERS_PATH'] = mkdtempSync(join(tmpdir(), 'gravador-'))
  const store = new Store(join(sentinel.dir, 'dados'))
  const add = (feature: string, name: string, value: string) =>
    store.addTest({ feature, name, viewport: null, steps: [{ action: 'abrir', url: `${system.origin}/login` }, { action: 'ver-texto', value }] })
  for (let index = 1; index <= 5; index++) add('Lentos', `Lento ${index}`, 'Texto que não existe')
  add('Acesso', 'Mostra o botão', 'Texto errado')
  store.saveSettings({ testBrowser: 'chrome', testWindow: false })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await sentinel.app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
  }, saved)
  await button('Testes').click()
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  system.stop()
}, 20_000)

it('baixa o gravador ao ligar a opção', async () => {
  await sentinel.runOptions()
  await ui.getByText('baixa o gravador de vídeo').waitFor()
  await ui.getByLabel('Guardar o vídeo das falhas').click()
  await vi.waitFor(async () => expect(await ui.getByLabel('Guardar o vídeo das falhas').isChecked()).toBe(true), 40_000)
  expect(await ui.evaluate(() => window.sentinel.getSettings())).toMatchObject({ testVideo: true })
  await sentinel.uiShot('opcoes-de-execucao')
}, 50_000)

it('guarda o vídeo da falha, que o aplicativo reproduz e salva', async () => {
  await ui.keyboard.press('Escape')
  await ui.getByLabel('Funcionalidade').selectOption('Acesso')
  await ui.locator('.bug-list button').first().click()
  await button('Executar').click()
  await button('Ver vídeo').click({ timeout: 20_000 })
  const video = ui.getByLabel('Vídeo da falha')
  // Decodificou, tem o tamanho esperado e cobre a espera de 6 s pelo texto.
  const facts = () =>
    video.evaluate((element) => {
      const { videoWidth, duration, currentTime, error } = element as HTMLVideoElement
      return { videoWidth, duration, currentTime, error: error?.message }
    })
  await vi.waitFor(async () => expect((await facts()).currentTime).toBeGreaterThan(0.5), 10_000)
  const { videoWidth, duration, error } = await facts()
  expect(error).toBeUndefined()
  expect(videoWidth).toBeGreaterThan(600)
  expect(duration).toBeGreaterThan(5)
  await sentinel.uiShot('video-da-falha')
  await button('Salvar vídeo').click()
  await ui.getByText('Vídeo salvo em').waitFor()
  // Assinatura de um arquivo WebM.
  expect(readFileSync(saved).subarray(0, 4).toString('hex')).toBe('1a45dfa3')
  await button('Ver tela').click()
  await ui.getByAltText('Tela no momento da falha').first().waitFor()
})

it('roda quantos testes a pessoa escolheu e interrompe o grupo inteiro', async () => {
  await ui.getByLabel('Funcionalidade').selectOption('Lentos')
  await sentinel.runOptions()
  await ui.getByLabel('Testes ao mesmo tempo').selectOption('4')
  await button('Executar 5 testes').click()
  await ui.getByText('4 ativos').waitFor()
  await ui.getByText('0 de 5 concluídos').waitFor()
  await sentinel.uiShot('execucao-em-grupo')
  await button('Interromper todos').click()
  await ui.getByText('Execução interrompida.').waitFor()
  await button('Executar 5 testes').waitFor()
  const tests = await ui.evaluate(() => window.sentinel.listTests())
  expect(tests.filter(({ feature }) => feature === 'Lentos').map(({ lastRun }) => lastRun)).toEqual([null, null, null, null, null])
  expect(sentinel.errors).toEqual([])
})
