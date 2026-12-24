import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'

const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const nav = () => ui.getByRole('navigation', { name: 'Seções das configurações' })
const search = () => ui.getByRole('searchbox', { name: 'Buscar nas configurações' })

beforeAll(async () => {
  await sentinel.launch()
  ui = sentinel.ui
  await button('Configurações').click()
}, 40_000)
beforeEach(() => sentinel.explainFailure())
afterAll(() => sentinel.app?.close().catch(() => {}), 20_000)

it('cada seção abre com o próprio título', async () => {
  const names = await nav().locator('.nav-group button').allInnerTexts()
  expect(names).toHaveLength(13)
  for (const name of names.map((text) => text.trim())) {
    await nav().getByRole('button', { name, exact: true }).click()
    await ui.locator('.settings').getByRole('heading', { level: 2, name: name === 'Novidades' ? /Novidades/ : name }).first().waitFor()
  }
  await sentinel.uiShot('configuracoes')
}, 40_000)

it('a busca acha pela palavra do dia a dia, abre a seção e leva ao controle', async () => {
  await ui.keyboard.press('Control+f')
  await search().fill('lgpd')
  await ui.getByText('1 resultado', { exact: true }).waitFor({ state: 'attached' })
  await search().press('Enter')
  await vi.waitFor(async () => expect(await ui.evaluate(() => document.activeElement?.id)).toBe('mascarar'))
  expect(await search().inputValue()).toBe('')
  await search().fill('CONEXOES')
  await search().press('ArrowDown')
  await ui.keyboard.press('Enter')
  await ui.getByRole('heading', { name: 'Inteligência artificial' }).waitFor()
  await search().fill('zzz')
  await ui.getByText('Nada com "zzz".').waitFor()
  await search().press('Escape')
  await nav().getByRole('button', { name: 'Perfil' }).waitFor()
})

it('na menor janela, a lista de seções rola e a última continua ao alcance', async () => {
  await sentinel.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1024, 640))
  await nav().getByRole('button', { name: 'Sobre' }).click()
  await ui.getByLabel('Versões oferecidas').waitFor()
  expect(await ui.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await sentinel.uiShot('configuracoes-1024')
  expect(sentinel.errors).toEqual([])
})
