import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { NO_IMAGE } from '../src/shared/app-bug'
import type { Bug } from '../src/shared/types'
import { TestApp } from './app'
import { FakeAndroid, HEIGHT, WIDTH } from './fake-android'

const hidden = randomUUID().slice(0, 12)
const phone = new FakeAndroid()
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const panel = (name: string) => ui.getByRole('complementary', { name, exact: true })
const report = () => ui.locator('.report', { has: ui.getByRole('heading', { name: 'Novo bug' }) })
const until = (check: () => unknown) => vi.waitFor(check, { timeout: 15_000, interval: 100 })
const api = <T>(name: string, ...args: unknown[]) => ui.evaluate(([key, list]) => (window as any).sentinel[key as string](...(list as unknown[])), [name, args] as const) as Promise<T>
const bugs = () => api<Bug[]>('listBugs')
const tap = async (x: number, y: number) => {
  const box = (await ui.locator('.device').boundingBox())!
  await ui.locator('.device').click({ position: { x: (x / WIDTH) * box.width, y: (y / HEIGHT) * box.height } })
}
const reportScreen = async () => {
  await sentinel.more('Relatar bug desta tela')
  await report().waitFor()
}
const discard = async () => {
  await button('Descartar relato').click()
  await report().waitFor({ state: 'detached' })
}
/** Tamanho da imagem e quantos pontos têm a cor da cobertura. */
const measure = (dataUrl: string) =>
  ui.evaluate(async (src) => {
    const image = new Image()
    image.src = src
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, image.width, image.height)
    let cover = 0
    for (let i = 0; i < data.length; i += 4) if (data[i] === 38 && data[i + 1] === 42 && data[i + 2] === 46) cover++
    return { width: image.width, height: image.height, cover }
  }, dataUrl)

beforeAll(async () => {
  phone.full = true
  await phone.start()
  phone.plug()
  process.env['SENTINELQA_ADB'] = phone.adb
  await sentinel.launch()
  ui = sentinel.ui
  await button('Aplicativo').click()
  await button('exemplo.loja').click()
  await panel('Aplicativo').waitFor()
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  delete process.env['SENTINELQA_ADB']
  await sentinel.app?.close()
  phone.stop()
}, 20_000)

it('relata a tela com os dados do aplicativo, e só a confirmação salva', async () => {
  phone.screen = 'carrinho'
  await reportScreen()
  const text = await report().innerText()
  for (const part of ['exemplo.loja 3.4.1', 'exemplo.loja.CarrinhoActivity', 'Nimbo X2, Android 15', `${WIDTH} x ${HEIGHT} px`]) expect(text).toContain(part)
  expect(await measure((await report().locator('.shots img').first().getAttribute('src'))!)).toMatchObject({ width: WIDTH, height: HEIGHT })
  await sentinel.uiShot('android-relato')
  // Sair da página não perde o relato.
  await button('Testes').click()
  await button('Aplicativo').click()
  await report().waitFor()
  expect(await bugs()).toEqual([])
  await discard()
  expect(await bugs()).toEqual([])
})

it('relata o elemento com a imagem parada, mesmo que o celular tenha mudado de tela', async () => {
  phone.screen = 'carrinho'
  await button('Inspecionar elemento').click()
  await ui.getByText(/Imagem parada às/).waitFor()
  await tap(60, 220)
  await panel('Elemento').waitFor()
  phone.screen = 'inicio'
  await panel('Elemento').getByRole('button', { name: 'Relatar bug' }).click()
  await report().waitFor()
  const text = await report().innerText()
  for (const part of ['exemplo.loja.CarrinhoActivity', 'Aplicar cupom', '120 x 50 px', 'x 20, y 200', 'android.widget.Button']) expect(text).toContain(part)
  const element = await report().getByRole('img', { name: 'Elemento' }).getAttribute('src')
  expect(await measure(element!)).toMatchObject({ width: 120, height: 50 })
  await button('Salvar bug').click()
  await ui.getByText('Bug 1 salvo.').waitFor()
  const [bug] = await bugs()
  expect(bug!.images.map(({ name }) => name)).toEqual(['tela.png', 'elemento.png'])
  expect(bug!.evidence.app).toMatchObject({ package: 'exemplo.loja', element: { locator: 'Aplicar cupom', box: { x: 20, y: 200, width: 120, height: 50 } } })
  await button('Parar de inspecionar').click()
})

it('com outro aplicativo ou as notificações na frente, sai sem imagem e diz o motivo', async () => {
  phone.front = 'exemplo.agenda'
  await reportScreen()
  await report().getByText(NO_IMAGE.outro).waitFor()
  expect(await report().locator('.shots img').count()).toBe(0)
  await discard()
  await button('Inspecionar elemento').click()
  await ui.getByText(/Imagem parada às/).waitFor()
  await tap(60, 60)
  await panel('Elemento').getByRole('button', { name: 'Relatar bug' }).click()
  await report().getByText(NO_IMAGE.outro).waitFor()
  expect(await report().innerText()).not.toContain('Atalhos')
  await discard()
  await button('Parar de inspecionar').click()
  phone.front = 'exemplo.loja'
  phone.shade = true
  await reportScreen()
  await report().getByText(NO_IMAGE.outro).waitFor()
  expect(await report().locator('.shots img').count()).toBe(0)
  await discard()
  phone.shade = false
  // Tela dividida: o foco é do aplicativo, mas a captura traria o outro.
  phone.beside = 'exemplo.agenda'
  await reportScreen()
  await report().getByText(NO_IMAGE.outro).waitFor()
  expect(await report().locator('.shots img').count()).toBe(0)
  await discard()
  phone.beside = ''
})

it('uma tela protegida sai sem imagem, com o motivo', async () => {
  phone.black = true
  await reportScreen()
  await report().getByText(NO_IMAGE.protegida).waitFor()
  expect(await report().locator('.shots img').count()).toBe(0)
  await discard()
  phone.black = false
})

it('avisa que o aplicativo fechou e relata com a última tela e o registro dele', async () => {
  phone.screen = 'carrinho'
  const looks = () => phone.commands.filter((line) => line.includes('mCurrentFocus') && line.includes('tail')).length
  const start = looks()
  await until(() => expect(looks()).toBeGreaterThan(start + 4))
  const stored = () => readdirSync(sentinel.dir, { recursive: true }).filter((name) => /tela\.png$/.test(String(name))).length
  const before = stored()
  phone.crash('dado da agenda', 'exemplo.agenda')
  phone.crash('carrinho vazio para ana@empresa.com')
  await ui.getByRole('alert').getByText(/exemplo\.loja fechou por um erro às/).waitFor({ timeout: 10_000 })
  expect(stored()).toBe(before)
  await sentinel.uiShot('android-fechou')
  await ui.getByRole('alert').getByRole('button', { name: 'Relatar bug' }).click()
  await report().waitFor()
  const text = await report().innerText()
  expect(text).toContain('Carrinho.java:42')
  expect(text).toContain('exemplo.loja.CarrinhoActivity')
  expect(text).not.toContain('agenda')
  expect(await measure((await report().locator('.shots img').first().getAttribute('src'))!)).toMatchObject({ width: WIDTH, height: HEIGHT })
  expect(await ui.locator('.crash-strip').count()).toBe(0)
  await button('Salvar bug').click()
  await ui.getByText('Bug 2 salvo.').waitFor()
})

it('a área coberta sai opaca no arquivo salvo e na exportação', async () => {
  await button('Bugs').click()
  await sentinel.openItem(1)
  await button('Marcar ou cobrir: Tela do celular').click()
  const editor = ui.getByRole('dialog', { name: /^Marcar captura/ })
  await editor.getByRole('button', { name: 'Cobrir' }).click()
  const canvas = editor.locator('canvas')
  await until(async () => expect(await canvas.evaluate((element) => (element as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 1, 1).data[3])).toBe(255))
  const box = (await canvas.boundingBox())!
  await ui.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.1)
  await ui.mouse.down()
  await ui.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.3, { steps: 4 })
  await ui.mouse.up()
  await editor.getByRole('button', { name: 'Aplicar na imagem' }).click()
  await button('Trocar captura').click()
  await ui.getByText('Captura trocada.').waitFor()
  await button('Exportar').click()
  await ui.getByText('Exportar Markdown', { exact: true }).click()
  await ui.getByText(/Exportado em/).waitFor()
  const files = readdirSync(sentinel.exports, { recursive: true }).map(String)
  const exported = readFileSync(join(sentinel.exports, files.find((name) => name.endsWith('tela.png'))!)).toString('base64')
  const least = WIDTH * 0.45 * HEIGHT * 0.17
  for (const image of [await api<string>('bugImage', 1, 'tela.png'), `data:image/png;base64,${exported}`]) {
    const { cover, width, height } = await measure(image)
    expect([width, height]).toEqual([WIDTH, HEIGHT])
    expect(cover).toBeGreaterThan(least)
  }
  expect(readFileSync(join(sentinel.exports, files.find((name) => name.endsWith('.md'))!), 'utf8')).toContain('- Aplicativo: exemplo.loja 3.4.1')
  await sentinel.uiShot('android-bug')
})

it('o reteste abre o aplicativo sem limpar os dados e avisa quando a versão mudou', async () => {
  await button('Abrir aplicativo').click()
  await ui.getByText(/A versão é a mesma do relato, 3\.4\.1/).waitFor()
  phone.version = '3.5.0'
  phone.front = 'launcher.exemplo'
  await button('Bugs').click()
  await sentinel.openItem(1)
  await button('Abrir aplicativo').click()
  await ui.getByText(/A versão instalada é 3\.5\.0, e o relato foi feito na 3\.4\.1/).waitFor()
  expect(phone.front).toBe('exemplo.loja')
  expect(phone.cleared).toBe(0)
  expect(phone.commands.some((line) => line.includes('force-stop exemplo.loja'))).toBe(false)
})

it('"Criar teste" leva o pedido ao agente no modo Aplicativo', async () => {
  await button('Bugs').click()
  await sentinel.openItem(1)
  await button('Criar teste').click()
  await until(async () => expect(await ui.getByLabel('Pedido ao agente').inputValue()).toContain('no aplicativo exemplo.loja, CarrinhoActivity'))
  expect(await ui.getByRole('group', { name: 'O que testar' }).getByRole('button', { name: 'Aplicativo' }).getAttribute('aria-pressed')).toBe('true')
  await until(async () => expect(await ui.getByRole('combobox', { name: 'Aplicativo' }).inputValue()).toBe('exemplo.loja'))
})

it('um teste que falhou abre o relato com a tela, os passos e o aparelho, sem a senha', async () => {
  const target = (label: string, id: string) => ({ label, selectors: [`app-id=exemplo.loja:id/${id}`] })
  await api('saveTest', {
    id: null, feature: 'Compra', name: 'Entra na conta', folder: '', tags: [], covers: [], examples: null,
    steps: [
      { action: 'abrir-app', app: 'exemplo.loja' },
      { action: 'tocar', target: target('Ver carrinho', 'carrinho') },
      { action: 'preencher', target: target('Senha', 'senha'), value: hidden, secret: true },
      { action: 'ver-elemento', target: target('Conta', 'conta') },
    ],
  })
  phone.leaky = true
  await button('Testes').click()
  await sentinel.openItem('Entra na conta')
  await ui.locator('.detail-head').getByRole('button', { name: 'Executar', exact: true }).click()
  await ui.locator('.detail-head').getByText('Falhou', { exact: true }).waitFor({ timeout: 25_000 })
  expect(phone.password).toBe(hidden)
  await button('Relatar bug').click()
  await report().waitFor()
  const text = await report().innerText()
  for (const part of ['Entra na conta', 'E preencho "Senha" com a senha de teste', 'Nimbo X2, Android 15', 'exemplo.loja.CarrinhoActivity', '3.5.0', 'senha a senha de teste recusada']) expect(text).toContain(part)
  expect(await measure((await report().locator('.shots img').first().getAttribute('src'))!)).toMatchObject({ width: WIDTH, height: HEIGHT })
  await button('Salvar bug').click()
  await ui.getByText(/Bug 3 salvo/).waitFor()
  // No relato manual, a senha escrita na tela também sai do título e dos dados.
  await button('Aplicativo').click()
  phone.screen = 'carrinho'
  await button('Inspecionar elemento').click()
  await ui.getByText(/Imagem parada às/).waitFor()
  await tap(100, 360)
  await panel('Elemento').getByRole('button', { name: 'Relatar bug' }).click()
  await report().waitFor()
  expect(await report().getByLabel('Título').inputValue()).toBe('Problema em Senha a senha de teste recusada')
  await button('Salvar bug').click()
  await ui.getByText(/Bug 4 salvo/).waitFor()
  expect(await bugs()).toHaveLength(4)
  expect(JSON.stringify([await bugs(), await api('listTests')]).split(hidden)).toHaveLength(1 + [...JSON.stringify((await api<any[]>('listTests')).map(({ steps }) => steps)).matchAll(new RegExp(hidden, 'g'))].length)
  expect(sentinel.errors).toEqual([])
}, 60_000)
