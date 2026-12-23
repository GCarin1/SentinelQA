import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'
import { FakeAndroid } from './fake-android'

const phone = new FakeAndroid()
const sentinel = new TestApp('return {}')
const folder = join(sentinel.dir, 'local', 'SentinelQA-emulador')
const slow = join(phone.dir, 'sem-aceleracao')
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const until = (check: () => unknown) => vi.waitFor(check, { timeout: 12_000, interval: 100 })

beforeAll(async () => {
  await phone.start()
  process.env['SENTINELQA_ADB'] = phone.adb
  process.env['SENTINELQA_EMULADOR'] = '1'
  process.env['LOCALAPPDATA'] = join(sentinel.dir, 'local')
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  delete process.env['SENTINELQA_ADB']
  delete process.env['LOCALAPPDATA']
  delete process.env['SENTINELQA_EMULADOR']
  await sentinel.app?.close()
  phone.stop()
}, 20_000)

it('oferece o emulador, com o tamanho e a licença, e avisa se o download falhar', async () => {
  await button('Aplicativo').click()
  await ui.getByText('Sem um celular?').waitFor()
  await ui.getByText(/2,2 GB, e o disco precisa de 15 GB livres/).waitFor()
  await sentinel.uiShot('emulador-oferta')
  await sentinel.app.evaluate(({ net }) => (net.fetch = async () => new Response('', { status: 403 })))
  await button('Baixar o emulador').click()
  await ui.getByText(/O download parou/).waitFor()
  await button('Baixar o emulador').waitFor()
})

it('orienta quando falta a virtualização', async () => {
  // Um emulador já instalado, com o programa de mentira.
  mkdirSync(join(folder, 'emulator'), { recursive: true })
  writeFileSync(join(folder, 'emulator', 'emulator'), phone.emulatorProgram, { mode: 0o755 })
  writeFileSync(join(folder, 'instalado.txt'), 'a4405349d8a9c52136ab7861e5331dc40e85574bd91cb8889a298a2ff4c52e26\n0455f853dcaf23e89b44f810e4b6391e8ef356326ec0e6c25b7f3f9de9ff5659')
  writeFileSync(slow, '')
  await sentinel.app.close()
  await sentinel.launch()
  ui = sentinel.ui
  await button('Aplicativo').click()
  await button('Ligar o emulador').click()
  await ui.getByText(/precisa da virtualização do Windows/).waitFor()
  await sentinel.uiShot('emulador-virtualizacao')
  expect(phone.emulatorOn).toBe(false)
}, 40_000)

it('liga, espera o Android e abre a tela dele sozinho', async () => {
  rmSync(slow)
  await button('Tentar de novo').click()
  await ui.getByText('Ligando o emulador').waitFor()
  await until(() => expect(phone.emulatorOn).toBe(true))
  // O adb já o vê, mas o Android dele ainda não respondeu.
  await new Promise((done) => setTimeout(done, 3000))
  expect(phone.running).toBe(false)
  phone.booted = true
  await ui.locator('.device img').waitFor()
  expect(await ui.getByLabel('Celular', { exact: true }).last().innerText()).toContain('Emulador do SentinelQA, Android 15')
  expect(phone.started!.args).toEqual(expect.arrayContaining(['-no-window', '-no-metrics', '5580']))
  expect(phone.started!.home).toBe(join(folder, 'avd'))
  await sentinel.uiShot('emulador-ligado')
}, 30_000)

it('desliga pelo menu e volta a oferecer', async () => {
  await sentinel.more('Desligar o emulador')
  await button('Ligar o emulador').waitFor()
  expect(phone.emulatorOn).toBe(false)
})

it('fecha o emulador ao sair do SentinelQA', async () => {
  await button('Ligar o emulador').click()
  await ui.locator('.device img').waitFor({ timeout: 15_000 })
  await sentinel.app.close()
  await until(() => expect(phone.emulatorOn).toBe(false))
  expect(sentinel.errors).toEqual([])
}, 40_000)
