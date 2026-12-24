import { expect, it } from 'vitest'
import { checkApp, colorsIn, contrastOf, type Pixels } from '../src/shared/app-accessibility'
import { readScreen } from '../src/shared/android'

type Box = [number, number, number, number]
const node = (kind: string, [x, y, w, h]: Box, at: Record<string, string> = {}, inside = '', app = 'exemplo.loja') =>
  `<${kind} package="${app}" class="${kind}" bounds="[${x},${y}][${x + w},${y + h}]" ${Object.entries(at).map(([key, value]) => `${key}="${value}"`).join(' ')}>${inside}</${kind}>`
const button = 'android.widget.Button'
const image = 'android.widget.ImageView'
const label = 'android.widget.TextView'
const field = 'android.widget.EditText'
const group = 'android.view.ViewGroup'
const tap = { clickable: 'true' }
const check = (views: string, density = 160, pixels: Pixels | null = null) =>
  Object.fromEntries(checkApp(readScreen(`<hierarchy width="360" height="720">${views}</hierarchy>`), 'exemplo.loja', density, pixels).map((issue) => [issue.id, issue]))
const paint = (width: number, height: number, color: (x: number, y: number) => number): Pixels => {
  const data = new Uint8Array(width * height * 4)
  for (let at = 0; at < width * height; at++) {
    const value = color(at % width, Math.floor(at / width))
    data.set([value & 255, (value >> 8) & 255, value >> 16, 255], at * 4)
  }
  return { data, width, height }
}

it('acusa o que se toca sem nome, e aceita o nome que está dentro', () => {
  const found = check(node(image, [0, 0, 48, 48], tap) + node(group, [0, 60, 300, 48], tap, node(label, [0, 60, 100, 20], { text: 'Pagar' })))
  expect(Object.keys(found)).toEqual(['sem-nome'])
  expect(found['sem-nome']).toMatchObject({ impact: 'critical', elements: [0], nodes: [{ selector: '0', html: 'Imagem' }] })
})

it('acusa campo sem rótulo e aceita a dica, sem levar o que foi digitado', () => {
  const found = check(node(field, [0, 0, 300, 48], { ...tap, text: 'joana@teste' }) + node(field, [0, 60, 300, 48], { ...tap, hint: 'Cupom' }))
  expect(found['campo-sem-rotulo']!.elements).toEqual([0])
  expect(JSON.stringify(found)).not.toContain('joana')
})

it('mede a área de toque em dp, com a densidade do aparelho', () => {
  const view = node(button, [0, 0, 96, 96], { ...tap, text: 'Ok' })
  expect(check(view, 320)).toEqual({})
  expect(check(view, 480)['toque-pequeno']!.nodes[0]!.summary).toContain('Tem 32 por 32 dp')
  expect(Object.keys(check(node(button, [0, 0, 60, 60], { ...tap, text: 'Ok' }), 480))).toEqual(['toque-minimo'])
})

it('não acusa a área do item cortado pela lista, do que está desligado nem do que está em uma linha maior', () => {
  const small = { ...tap, text: 'Ok' }
  expect(check(node('android.widget.ListView', [0, 100, 360, 300], { scrollable: 'true' }, node(button, [0, 380, 360, 20], small)))).toEqual({})
  expect(check(node(button, [0, 0, 20, 20], { ...small, enabled: 'false' }))).toEqual({})
  expect(check(node(group, [0, 0, 360, 60], { ...tap, 'content-desc': 'Aceitar' }, node('android.widget.CheckBox', [0, 10, 30, 30], { ...tap, checkable: 'true', 'content-desc': 'Termos' })))).toEqual({})
})

it('acusa nome de arquivo e nome repetido', () => {
  const found = check(node(image, [0, 0, 80, 80], { 'content-desc': 'ic_cart' }) + node(button, [0, 90, 80, 48], { ...tap, text: 'Remover' }) + node(button, [0, 150, 80, 48], { ...tap, text: 'Remover' }))
  expect(Object.keys(found)).toEqual(['nome-de-arquivo', 'nome-repetido'])
  expect(found['nome-repetido']!.elements).toEqual([1, 2])
})

it('ignora outro aplicativo, elemento sem tamanho e página web', () => {
  expect(check(node(image, [0, 0, 20, 20], tap, '', 'com.android.systemui') + node(image, [0, 0, 0, 0], tap) + node('android.webkit.WebView', [0, 100, 360, 300], {}, node(image, [0, 100, 20, 20], tap)))).toEqual({})
})

it('mede o contraste na imagem e só acusa o que está claramente abaixo', () => {
  expect(contrastOf(0x000000, 0xffffff)).toBeCloseTo(21, 1)
  const text = (color: number) => paint(100, 20, (x, y) => (x % 10 === 0 && y > 4 && y < 16 ? color : 0xffffff))
  const view = node(label, [0, 0, 100, 20], { text: 'Total do pedido' })
  expect(check(view, 160, text(0xaaaaaa))['contraste-baixo']!.nodes[0]!.summary).toBe('Contraste de 2,3 para 1, com texto #aaaaaa sobre #ffffff. O mínimo é 4,5 para 1.')
  expect(check(view, 160, text(0x767676))).toEqual({})
  expect(check(view, 160, null)).toEqual({})
})

it('não mede sobre foto, nem quando não há letra à vista ou o elemento sai da tela', () => {
  const box = { x: 0, y: 0, width: 50, height: 50 }
  expect(colorsIn(paint(50, 50, (x, y) => (x * 5 << 16) | (y * 5)), box)).toBeNull()
  expect(colorsIn(paint(50, 50, () => 0x112233), box)).toBeNull()
  expect(colorsIn(paint(50, 50, () => 0x112233), { ...box, x: 60 })).toBeNull()
})

it('acusa linhas baixas de uma lista, menos as cortadas pela borda dela', () => {
  const row = (y: number) => node(group, [0, y, 360, 30], { ...tap, 'content-desc': `Pedido ${y}` })
  const list = (rows: string, kind = 'androidx.recyclerview.widget.RecyclerView') => check(node(kind, [0, 100, 360, 400], { scrollable: 'true' }, rows))
  expect(list(row(150) + row(200) + row(250))['toque-pequeno']!.elements).toHaveLength(3)
  expect(list(row(100) + row(200) + row(470))['toque-pequeno']!.elements).toHaveLength(1)
  // Uma lista que rola de lado corta nas laterais.
  const chip = (x: number) => node(button, [x, 110, 60, 30], { ...tap, 'content-desc': `Filtro ${x}` })
  expect(list(chip(0) + chip(100) + chip(300))['toque-pequeno']!.elements).toHaveLength(1)
})

it('aceita o rótulo que vem dentro do campo, como no Compose', () => {
  const inside = (text: string) => check(node(field, [16, 100, 328, 56], tap, node(label, [20, 104, 100, 20], { text })))
  expect(inside('E-mail')['campo-sem-rotulo']).toBeUndefined()
  expect(inside('')['campo-sem-rotulo']!.elements).toHaveLength(1)
})
