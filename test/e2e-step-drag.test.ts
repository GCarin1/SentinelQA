import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { Store } from '../src/main/store'
import type { TestCase } from '../src/shared/steps'
import { TestApp } from './app'

const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const list = () => ui.getByRole('list', { name: 'Passos' })
const boxes = () => list().locator(':scope > li:not(.leaving)')
/** O que identifica cada passo, na ordem em que estão. */
const MARKS = ['que abro', 'preencho', 'Entrar na loja', 'requisição', 'vejo o texto']
const order = async () => (await boxes().locator('.say').allInnerTexts()).map((text) => [...MARKS, 'clico em'].find((mark) => text.includes(mark)) ?? text)
const numbers = () => boxes().locator('.n').allInnerTexts()
const tops = () => boxes().evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top))
const heights = () => boxes().evaluateAll((items) => items.map((item) => (item as HTMLElement).offsetHeight))
const head = (index: number) => boxes().nth(index).locator('.say')
const still = () => expect.poll(() => ui.locator('.builder').evaluate((form) => form.getAnimations({ subtree: true }).length)).toBe(0)

/** Aperta no centro da alça, ou da frase do passo. */
async function grab(index: number, by: '.grip' | '.say' = '.grip') {
  const box = (await boxes().nth(index).locator(by).boundingBox())!
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await ui.mouse.move(at.x, at.y)
  await ui.mouse.down()
  return at
}

beforeAll(async () => {
  const store = new Store(join(sentinel.dir, 'dados'))
  const cupom = { id: 'el-cupom', name: 'Cupom', kind: 'textbox', selectors: ['#cupom'], status: null, checkedAt: null }
  const aplicar = { ...cupom, id: 'el-aplicar', name: 'Aplicar', kind: 'button', selectors: ['#aplicar'] }
  store.saveSiteScreen({ id: 'tela-loja', name: 'Loja', url: '/loja', elements: [cupom, aplicar] })
  store.addMethod({ name: 'Entrar na loja', params: [], steps: [{ action: 'abrir', url: 'http://localhost/entrar' }, { action: 'ver-texto', value: 'Olá' }] })
  store.addTest({
    feature: 'Loja',
    name: 'Aplica um cupom',
    viewport: null,
    steps: [
      { action: 'abrir', url: 'http://localhost/loja' },
      { action: 'preencher', target: { label: 'Cupom', selectors: ['#cupom'], element: 'el-cupom' }, value: 'PROMO10' },
      { action: 'usar', method: 'Entrar na loja', values: {} },
      { action: 'requisicao', method: 'GET', url: '/api/pedidos', status: 200 },
      { action: 'ver-texto', value: '90,00' },
    ],
  })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await button('Testes').click()
  await sentinel.openItem('Aplica um cupom')
  await button('Editar passos').click()
  await boxes().first().waitFor()
  await sentinel.uiShot('repouso')
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(() => sentinel.app?.close(), 20_000)

it('a caixa segue o ponteiro, as vizinhas abrem espaço e a ordem muda ao soltar', async () => {
  expect(await order()).toEqual(MARKS)
  await still()
  const before = await tops()
  const [height] = await heights()
  const at = await grab(0)
  await ui.mouse.move(at.x, at.y + 62, { steps: 8 })
  await still()
  const during = await tops()
  // A caixa cresce um pouco ao ser levantada.
  expect(Math.abs(during[0]! - before[0]! - 62)).toBeLessThan(3)
  expect(Math.abs(before[1]! - during[1]! - height! - 8)).toBeLessThan(1)
  expect(during.slice(2)).toEqual(before.slice(2))
  expect(await order()).toEqual(MARKS)
  expect(await numbers()).toEqual(['2', '1', '3', '4', '5'])
  await sentinel.uiShot('arrastando')
  await ui.mouse.up()
  await still()
  expect(await order()).toEqual([MARKS[1], MARKS[0], ...MARKS.slice(2)])
  await sentinel.uiShot('solto')
})

it('arrastar pela frase não abre o passo, e um clique nela abre', async () => {
  const initial = await order()
  const at = await grab(1, '.say')
  await ui.mouse.move(at.x, at.y - 62, { steps: 8 })
  await ui.mouse.up()
  await still()
  expect(await order()).toEqual([initial[1], initial[0], ...initial.slice(2)])
  expect(await list().locator('[aria-expanded="true"]').count()).toBe(0)
  await head(3).click()
  expect(await head(3).getAttribute('aria-expanded')).toBe('true')
})

it('o passo aberto abre um espaço do tamanho dele, e Esc o devolve sem fechá-lo', async () => {
  await still()
  const before = await tops()
  const all = await heights()
  expect(all[3]).toBeGreaterThan(all[0]! * 2)
  const at = await grab(3)
  await ui.mouse.move(at.x, at.y - 90, { steps: 10 })
  await expect.poll(async () => Math.round((await tops())[2]! - before[2]!)).toBe(all[3]! + 8)
  await sentinel.uiShot('arrastando-aberto')
  await ui.keyboard.press('Escape')
  await still()
  expect(await order()).toEqual(MARKS)
  expect(await tops()).toEqual(before)
  expect(await head(3).getAttribute('aria-expanded')).toBe('true')
  // O ponteiro ainda pressionado não volta a mover nada.
  await ui.mouse.move(at.x, at.y - 40)
  await ui.mouse.up()
  expect(await order()).toEqual(MARKS)
})

it('a lista rola quando o ponteiro chega à borda', async () => {
  const pane = ui.locator('.work > .pane')
  const position = () => pane.evaluate((element) => element.scrollTop)
  await pane.evaluate((element) => (element.scrollTop = 0))
  const at = await grab(0)
  const { y, height } = (await pane.boundingBox())!
  await ui.mouse.move(at.x, y + height - 5, { steps: 10 })
  await expect.poll(position).toBeGreaterThan(40)
  await ui.keyboard.press('Escape')
  await ui.mouse.up()
  expect(await order()).toEqual(MARKS)
})

it('pelo teclado, Espaço levanta, as setas movem, Esc devolve e Espaço solta', async () => {
  await head(3).click()
  await still()
  const said = ui.locator('.builder [aria-live]')
  await button('Arrastar passo 1').focus()
  await ui.keyboard.press('Space')
  expect(await said.innerText()).toContain('Passo 1 levantado')
  await ui.keyboard.press('ArrowDown')
  await ui.keyboard.press('ArrowDown')
  expect(await said.innerText()).toBe('Posição 3 de 5.')
  await sentinel.uiShot('teclado')
  await ui.keyboard.press('Escape')
  expect(await order()).toEqual(MARKS)

  await ui.keyboard.press('Space')
  await ui.keyboard.press('ArrowDown')
  await ui.keyboard.press('Space')
  expect(await order()).toEqual([MARKS[1], MARKS[0], ...MARKS.slice(2)])
  expect(await said.innerText()).toBe('Passo solto na posição 2.')
  // O foco acompanha o passo.
  expect(await ui.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('Arrastar passo 2')
  await sentinel.menu('Opções do passo 2', 'Subir')
  await still()
  expect(await order()).toEqual(MARKS)
})

it('incluir abre espaço, tirar recolhe, e o que se salva é a ordem da tela', async () => {
  // O elemento entra depois do passo aberto; logo após o clique, o seguinte ainda está onde estava.
  await head(1).click()
  await still()
  const next = boxes().filter({ hasText: 'Entrar na loja' })
  const from = (await next.boundingBox())!.y
  const opening = await ui.locator('.rail .el', { hasText: 'Aplicar' }).evaluate((element: HTMLElement) => {
    element.click()
    return [...document.querySelectorAll('.step-cards > li')].find((item) => item.textContent!.includes('Entrar na loja'))!.getBoundingClientRect().top
  })
  expect(Math.abs(opening - from)).toBeLessThan(2)
  await still()
  expect(await boxes().count()).toBe(6)
  expect((await next.boundingBox())!.y).not.toBeCloseTo(from, 0)
  await sentinel.uiShot('acrescentado')

  await button('Opções do passo 4').click()
  const closing = await ui.locator(':popover-open').getByRole('menuitem', { name: 'Tirar' }).evaluate((remove: HTMLElement) => {
    remove.click()
    return document.querySelectorAll('.step-cards > li.leaving').length
  })
  expect(closing).toBe(1)
  await expect.poll(() => list().locator(':scope > li').count()).toBe(5)
  await sentinel.uiShot('tirado')
  await button('Salvar teste').click()
  await ui.getByText('Teste salvo.').waitFor()
  const [saved] = (await ui.evaluate(() => (window as any).sentinel.listTests())) as TestCase[]
  expect(saved!.steps.map(({ action }) => action)).toEqual(['abrir', 'preencher', 'clicar', 'requisicao', 'ver-texto'])
})

it('os passos de um fluxo se arrastam do mesmo jeito', async () => {
  await ui.getByRole('group', { name: 'Partes do projeto' }).getByRole('button', { name: /^Fluxos/ }).click()
  await button('Editar passos').click()
  const steps = ui.locator('.step-editor ol > li')
  const labels = () => steps.locator('label').evaluateAll((items) => items.map((item) => item.firstChild!.textContent))
  expect(await labels()).toEqual(['Abrir o endereço', 'Texto que aparece'])
  // Medir com a página ainda entrando daria a posição errada da alça.
  await expect.poll(() => ui.evaluate(() => document.getAnimations().filter(({ playState }) => playState === 'running').length)).toBe(0)
  const from = (await steps.nth(1).boundingBox())!
  const grip = (await button('Arrastar passo 1').boundingBox())!
  await ui.mouse.move(grip.x + 12, grip.y + 16)
  await ui.mouse.down()
  await ui.mouse.move(grip.x + 12, grip.y + 86, { steps: 8 })
  await expect.poll(async () => Math.round(from.y - (await steps.nth(1).boundingBox())!.y)).toBe(Math.round(from.height + 8))
  await sentinel.uiShot('fluxo')
  await ui.mouse.up()
  expect(await labels()).toEqual(['Texto que aparece', 'Abrir o endereço'])
  await ui.locator('.step-editor').getByRole('button', { name: 'Cancelar' }).click()
  await ui.getByRole('dialog').getByRole('button', { name: 'Sair sem salvar' }).click()
  await ui.getByRole('group', { name: 'Partes do projeto' }).getByRole('button', { name: /^Testes/ }).click()
  await sentinel.openItem('Aplica um cupom')
})

it('com movimento reduzido, tudo muda de uma vez e nada fica para trás', async () => {
  await ui.emulateMedia({ reducedMotion: 'reduce' })
  await button('Editar passos').click()
  await sentinel.menu('Opções do passo 1', 'Tirar')
  await expect.poll(() => list().locator(':scope > li').count()).toBe(4)
  const initial = await order()
  const before = await tops()
  const at = await grab(0)
  await ui.mouse.move(at.x, at.y + 62, { steps: 4 })
  expect(Math.abs((await tops())[1]! - before[0]!)).toBeLessThan(2)
  await ui.mouse.up()
  expect(await order()).toEqual([initial[1], initial[0], ...initial.slice(2)])
  expect(sentinel.errors).toEqual([])
})
