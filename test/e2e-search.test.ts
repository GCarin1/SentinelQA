import { join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { evidence } from './fixtures'

const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const dialog = () => ui.getByRole('dialog', { name: 'Buscar em tudo' })
const field = () => dialog().getByRole('combobox')
const options = () => dialog().getByRole('option').allInnerTexts().then((all) => all.map((text) => text.replace(/\s+/g, ' ')))
const current = () => ui.locator('.sidebar .nav[aria-current=page]').innerText()
const search = async (text: string) => {
  await ui.keyboard.press('Control+k')
  await field().fill(text)
}

beforeAll(async () => {
  const store = new Store(join(sentinel.dir, 'dados'))
  store.addTest({ feature: 'Carrinho', name: 'Finalizar o pedido', folder: '', viewport: null, steps: [{ action: 'abrir', url: 'https://loja.exemplo/' }] })
  store.addTest({ feature: 'Carrinho', name: 'Validação do cupom', folder: '', viewport: null, steps: [{ action: 'abrir', url: 'https://loja.exemplo/' }] })
  store.addBug({ evidence, images: [] }, { title: 'Cupom cobrado duas vezes', description: 'd', severity: 'alta' }, { unseen: false })
  store.manual.addScript({ feature: 'Carrinho', title: 'Conferir o cupom na mão', before: '', steps: [{ action: 'Aplicar', expected: '' }] })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await ui.evaluate(() => (window as any).sentinel.saveScreen({ id: '', name: 'Tela de cupom', url: '/cupom', elements: [] }))
}, 60_000)
afterAll(async () => void (await sentinel.app?.close()), 20_000)

it('acha em todos os lugares, sem acento, e abre pelo teclado', async () => {
  await search('cupom')
  await vi.waitFor(async () => expect(await options()).toHaveLength(4))
  expect((await options()).join('; ')).toMatch(/Validação do cupom Teste 2, Carrinho.*Conferir o cupom na mão Carrinho.*|Cupom cobrado/)
  if (process.env['SHOTS_DIR']) await ui.waitForTimeout(400), await ui.screenshot({ path: join(process.env['SHOTS_DIR'], 'busca.png') })
  await field().fill('validacao')
  await field().press('Enter')
  await ui.getByRole('heading', { name: 'Validação do cupom' }).waitFor()
  expect(await dialog().count()).toBe(0)

  await search('cobrado')
  await vi.waitFor(async () => expect(await options()).toHaveLength(1))
  await field().press('Enter')
  await ui.locator('.bug-detail', { hasText: 'Cupom cobrado duas vezes' }).waitFor()

  await search('na mao')
  await dialog().getByRole('option', { name: /Conferir o cupom/ }).click()
  await ui.getByRole('region', { name: 'Roteiro' }).getByRole('heading', { name: 'Conferir o cupom na mão' }).waitFor()

  await search('tela de cupom')
  await dialog().getByRole('option', { name: /Tela de cupom/ }).click()
  await ui.locator('button[aria-current=true]', { hasText: 'Tela de cupom' }).waitFor()
})

it('leva à opção das Configurações e às páginas, e Esc fecha sem sair do lugar', async () => {
  await search('mascarar dados')
  await field().press('Enter')
  await vi.waitFor(async () => expect(await ui.evaluate(() => document.activeElement?.id)).toBe('mascarar'))
  await ui.locator('.sidebar').getByRole('button', { name: 'Buscar' }).click()
  // Sem texto, a lista é a das páginas; as setas dão a volta.
  await field().press('ArrowUp')
  await field().press('ArrowDown')
  await field().press('Enter')
  await vi.waitFor(async () => expect(await current()).toContain('Navegador'))
  await search('xyzxyz')
  await dialog().getByText('Nada com "xyzxyz".').waitFor()
  await field().press('Escape')
  await vi.waitFor(async () => expect(await dialog().count()).toBe(0))
  expect(await current()).toContain('Navegador')
  expect(sentinel.errors).toEqual([])
})
