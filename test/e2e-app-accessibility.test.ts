import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'
import { FakeAndroid } from './fake-android'

const phone = new FakeAndroid()
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const panel = () => ui.getByRole('complementary', { name: 'Acessibilidade da tela', exact: true })
const issue = (title: string) => panel().locator('details').filter({ hasText: title })

beforeAll(async () => {
  phone.full = true
  phone.screen = 'carrinho'
  await phone.start()
  phone.plug()
  vi.stubEnv('SENTINELQA_ADB', phone.adb)
  await sentinel.launch()
  ui = sentinel.ui
  await button('Aplicativo').click()
  await button('exemplo.loja').click()
  phone.screen = 'carrinho'
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  vi.unstubAllEnvs()
  await sentinel.app?.close()
  phone.stop()
}, 20_000)

it('verifica a tela aberta, mostra o elemento e relata o bug com a imagem', async () => {
  await sentinel.menu('Analisar', 'Verificar acessibilidade')
  const [bar, all] = await ui.evaluate(() => [document.querySelector('.toolbar')!, document.documentElement].map((item) => item.scrollWidth - item.clientWidth))
  expect([bar, all]).toEqual([0, 0])
  await panel().getByRole('button', { name: 'Verificar esta tela' }).click()
  await panel().getByText(/problemas? em/).waitFor()
  await issue('O que se toca precisa ter um nome').locator('summary').click()
  await issue('O que se toca precisa ter um nome').getByRole('button', { name: 'Mostrar na tela' }).click()
  const [mark, device] = [(await ui.locator('.device .mark').boundingBox())!, (await ui.locator('.device').boundingBox())!]
  expect((mark.y - device.y) / device.height).toBeCloseTo(400 / 720, 1)
  await sentinel.uiShot('acessibilidade-aplicativo')
  await issue('O que se toca precisa ter um nome').getByRole('button', { name: 'Relatar bug' }).click()
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
  await vi.waitFor(async () => expect(await ui.getByLabel('Título').inputValue()).toBe('O que se toca precisa ter um nome'))
  expect(await ui.getByLabel('Descrição').inputValue()).toContain('contentDescription')
  await sentinel.uiShot('acessibilidade-relato')
  await button('Descartar relato').click()
  await panel().waitFor()
}, 40_000)

it('usa a densidade que vale no aparelho', async () => {
  expect(await issue('A área de toque').count()).toBe(0)
  phone.density = 'Physical density: 160\nOverride density: 240\n'
  await panel().getByRole('button', { name: 'Verificar de novo' }).click()
  await issue('A área de toque é menor que o recomendado').waitFor()
}, 20_000)

it('avisa quando a imagem é protegida e quando o aplicativo não está na tela', async () => {
  phone.black = true
  await panel().getByRole('button', { name: 'Verificar de novo' }).click()
  await panel().getByText('O contraste não foi medido').waitFor()
  phone.black = false
  phone.front = 'launcher.exemplo'
  await panel().getByRole('button', { name: 'Verificar de novo' }).click()
  await ui.getByText('Abra o aplicativo exemplo.loja no celular, na tela que você quer verificar.').waitFor()
  expect(sentinel.errors).toEqual([])
}, 20_000)
