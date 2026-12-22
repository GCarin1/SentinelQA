import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'
import { FakeAndroid, HEIGHT, WIDTH } from './fake-android'

const phone = new FakeAndroid()
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const panel = (name: string) => ui.getByRole('complementary', { name, exact: true })
const device = () => ui.locator('.device')
const at = async (x: number, y: number) => {
  const box = (await device().boundingBox())!
  return { x: (x / WIDTH) * box.width, y: (y / HEIGHT) * box.height }
}
const tap = async (x: number, y: number) => device().click({ position: await at(x, y) })
const screens = () => ui.locator('.mapped .title').allInnerTexts()
const until = (check: () => unknown) => vi.waitFor(check, { timeout: 12_000, interval: 100 })

beforeAll(async () => {
  await phone.start()
  process.env['SENTINELQA_ADB'] = phone.adb
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  delete process.env['SENTINELQA_ADB']
  await sentinel.app?.close()
  phone.stop()
}, 20_000)

it('orienta a conectar e a autorizar, e depois conecta sozinho', async () => {
  await button('Aplicativo').click()
  await ui.getByText('Conecte um celular').waitFor()
  phone.plug('unauthorized')
  await ui.getByText('Autorize este computador no celular').waitFor()
  await sentinel.uiShot('android-autorizar')
  phone.plug()
  await ui.locator('.device img').waitFor()
  expect(await ui.getByLabel('Celular', { exact: true }).last().innerText()).toContain('Nimbo X2, Android 15')
})

it('instala um APK, pergunta antes de apagar a versão do celular e abre o aplicativo', async () => {
  const helper = join(dirname(createRequire(import.meta.url).resolve('appium-uiautomator2-server/package.json')), 'apks', 'appium-uiautomator2-server-debug-androidTest.apk')
  const apk = join(phone.dir, 'loja.apk')
  copyFileSync(helper, apk)
  await sentinel.app.evaluate(({ dialog }, path) => (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })), apk)
  phone.installReply = ['INSTALL_FAILED_VERSION_DOWNGRADE']
  await button('Instalar arquivo .apk').click()
  await ui.getByText(/O celular tem uma versão mais nova \(11\.7\.23\)/).waitFor()
  await button('Cancelar').click()
  await until(() => expect(phone.commands.some((line) => line.includes('uninstall'))).toBe(false))
  phone.installReply = ['INSTALL_FAILED_UPDATE_INCOMPATIBLE']
  await button('Instalar arquivo .apk').click()
  await button('Desinstalar e instalar').click()
  await panel('Aplicativo').waitFor()
  expect(phone.commands.some((line) => line.endsWith(' uninstall io.appium.uiautomator2.server.test'))).toBe(true)
  // O aplicativo de verdade é o que a pessoa escolhe entre os instalados.
  await button(/^io\.appium/).click()
  await button('exemplo.loja').click()
  await until(async () => expect(await panel('Aplicativo').innerText()).toContain('exemplo.loja'))
})

it('toca, segura, rola e digita no celular, com acentos', async () => {
  await tap(300, 400)
  await until(() => expect(phone.calls.at(-1)).toMatchObject({ path: '/appium/gestures/click' }))
  const { offset } = phone.calls.at(-1)!.body
  expect(Math.abs(offset.x - 300) + Math.abs(offset.y - 400)).toBeLessThan(4)
  await device().click({ position: await at(300, 400), delay: 600 })
  await until(() => expect(phone.calls.at(-1)?.path).toBe('/appium/gestures/long_click'))
  await device().hover()
  await ui.mouse.wheel(0, 200)
  await until(() => expect(phone.commands.some((line) => /input swipe \d+ \d+ \d+ \d+ 350$/.test(line))).toBe(true))
  phone.screen = 'carrinho'
  await device().focus()
  await ui.keyboard.type('Oi $x')
  await until(() => expect(phone.typed).toBe('Oi $x'))
  await device().evaluate((element) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text', ' ação')
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }))
  })
  await until(() => expect(phone.typed).toBe('Oi $x ação'))
  await ui.keyboard.press('Escape')
  await until(() => expect(phone.screen).toBe('inicio'))
})

it('mapeia cada tela enquanto a pessoa navega e entrega na pasta', async () => {
  phone.scrolled = 0
  await button('Mapear telas').click()
  await until(async () => expect(await screens()).toEqual(['Produtos']))
  await sentinel.app.evaluate(({ dialog }, path) => (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })), sentinel.exports)
  await button('Salvar em uma pasta').click()
  await ui.getByText(/^Salvando em/).waitFor()
  const folder = join(sentinel.exports, readdirSync(sentinel.exports)[0]!)
  expect(readdirSync(join(folder, 'telas'))).toEqual(['01-produtos.png'])

  // Navega com o dedo no próprio celular: o mapa acompanha do mesmo jeito.
  phone.screen = 'carrinho'
  await until(async () => expect(await screens()).toEqual(['Carrinho', 'Produtos']))
  await until(() => expect(readFileSync(join(folder, 'localizadores.py'), 'utf8')).toContain('APLICAR_CUPOM = (AppiumBy.ACCESSIBILITY_ID, "Aplicar cupom")'))
  expect(readdirSync(join(folder, 'telas'))).toEqual(['01-produtos.png', '02-carrinho.png'])
  expect(readFileSync(join(folder, 'mapa.md'), 'utf8')).toContain('exemplo.loja.CarrinhoActivity')
  expect(readdirSync(folder).map((name) => (name === 'telas' ? '' : readFileSync(join(folder, name), 'utf8'))).join()).not.toContain('ação')

  // Voltar não repete a tela, e sair do aplicativo não guarda nada.
  phone.screen = 'inicio'
  phone.front = 'launcher.exemplo'
  await ui.getByText('Você está fora do aplicativo. Nada é guardado.').waitFor()
  phone.front = 'exemplo.loja'
  await ui.getByText(/^Mapeando\./).waitFor()
  await ui.waitForTimeout(1200)
  expect(await screens()).toEqual(['Carrinho', 'Produtos'])

  await ui.locator('.mapped-head').first().click()
  await sentinel.uiShot('android-mapa')
  await button('Copiar o identificador de Cupom').click()
  expect(await sentinel.app.evaluate(({ clipboard }) => clipboard.readText())).toBe('exemplo.loja:id/cupom')
  await button('Renomear').click()
  await ui.getByLabel('Nome da tela').fill('Sacola')
  await ui.getByLabel('Nome da tela').press('Enter')
  await until(() => expect(readdirSync(join(folder, 'telas'))).toEqual(['01-produtos.png', '02-sacola.png']))
}, 40_000)

it('retoma o mapa quando o cabo volta', async () => {
  phone.unplug()
  await ui.getByText(/^A conexão com o celular caiu/).waitFor()
  phone.screen = 'inicio'
  phone.plug()
  await ui.getByText(/^Mapeando\./).waitFor({ timeout: 15_000 })
  await button('Guardar a tela de agora').click()
  await until(async () => expect(await screens()).toEqual(['Produtos 2', 'Sacola', 'Produtos']))
}, 40_000)

it('avisa quando a pasta do mapa some', async () => {
  rmSync(join(sentinel.exports, readdirSync(sentinel.exports)[0]!), { recursive: true })
  await button('Guardar a tela de agora').click()
  await ui.getByText(/^O mapa não foi salvo em/).waitFor()
  await button('Salvar em uma pasta').waitFor()
  await button('Terminar').click()
  await button('Mapear telas').click()
  await ui.getByText('Começar outro mapa?').waitFor()
  await button('Cancelar').click()
})

it('inspeciona um elemento com a tela parada, pelo mouse e pelo teclado', async () => {
  await button('Inspecionar elemento').click()
  await ui.getByText(/^Imagem parada às/).waitFor()
  const before = phone.calls.length
  await tap(100, 125)
  await panel('Elemento').waitFor()
  expect(await panel('Elemento').innerText()).toContain('Botão, único nesta tela pelo identificador')
  await sentinel.uiShot('android-elemento')
  await button('Copiar xpath').click()
  expect(await sentinel.app.evaluate(({ clipboard }) => clipboard.readText())).toBe('//android.widget.Button[@resource-id="exemplo.loja:id/carrinho"]')
  await button('Elemento de fora').click()
  await until(async () => expect(await panel('Elemento').innerText()).toContain('android.widget.FrameLayout'))
  await button('Fechar o elemento').click()
  await device().focus()
  await ui.keyboard.press('ArrowDown')
  await ui.keyboard.press('ArrowDown')
  await ui.keyboard.press('Enter')
  await until(async () => expect(await panel('Elemento').innerText()).toContain('Produtos'))
  expect(phone.calls.length).toBe(before)
  await device().focus()
  await ui.keyboard.press('Escape')
  await button('Inspecionar elemento').waitFor()
})

it('explica uma tela protegida e limpa os dados só depois de confirmar', async () => {
  phone.black = true
  await ui.getByText(/^A imagem veio toda preta/).waitFor()
  phone.black = false
  await sentinel.more('Limpar os dados do aplicativo')
  await button('Limpar os dados').click()
  await until(() => expect(phone.commands.some((line) => line.endsWith('pm clear exemplo.loja'))).toBe(true))
})

it('ao fechar, encerra o auxiliar no celular', async () => {
  expect(phone.running).toBe(true)
  await sentinel.app.close()
  await until(() => expect(phone.running).toBe(false))
  expect(phone.commands.some((line) => /forward --remove tcp:\d+$/.test(line))).toBe(true)
  expect(sentinel.errors).toEqual([])
  expect(existsSync(phone.adb)).toBe(true)
})
