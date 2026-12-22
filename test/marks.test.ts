import { expect, it } from 'vitest'
import { isDrawn, lineWidth, paint, type Mark, type Pixels } from '../src/shared/marks'

const white = (width: number, height: number): Pixels => ({ width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) })
const at = ({ width, data }: Pixels, x: number, y: number) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)]
const COVER = [38, 42, 46, 255]
const LINE = [200, 64, 56, 255]
const WHITE = [255, 255, 255, 255]

it('cobre todos os pontos tocados pela área, em qualquer sentido do arrasto, e só eles', () => {
  for (const [from, to] of [[{ x: 10.4, y: 5.6 }, { x: 20.2, y: 9.1 }], [{ x: 20.2, y: 9.1 }, { x: 10.4, y: 5.6 }]] as const) {
    const pixels = white(40, 20)
    paint(pixels, [{ kind: 'cobrir', from, to }])
    for (let y = 0; y < 20; y++)
      for (let x = 0; x < 40; x++) expect(at(pixels, x, y), `${x},${y}`).toEqual(x >= 10 && x <= 20 && y >= 5 && y <= 9 ? COVER : WHITE)
  }
})

it('não deixa rastro do que foi coberto', () => {
  const plain = white(40, 20)
  const secret = white(40, 20)
  secret.data.fill(0, 4 * (6 * 40 + 12), 4 * (6 * 40 + 18))
  const marks: Mark[] = [{ kind: 'cobrir', from: { x: 10, y: 5 }, to: { x: 20, y: 9 } }]
  paint(plain, marks)
  paint(secret, marks)
  expect(secret.data).toEqual(plain.data)
})

it('desenha a caixa no contorno e deixa o meio como estava', () => {
  const pixels = white(200, 100)
  paint(pixels, [{ kind: 'caixa', from: { x: 40, y: 20 }, to: { x: 160, y: 80 } }])
  for (const [x, y] of [[40, 50], [160, 50], [100, 20], [100, 80]] as const) expect(at(pixels, x, y)).toEqual(LINE)
  expect(at(pixels, 100, 50)).toEqual(WHITE)
  expect(at(pixels, 30, 50)).toEqual(WHITE)
})

it('desenha a seta com a ponta onde o arrasto terminou', () => {
  const pixels = white(400, 200)
  paint(pixels, [{ kind: 'seta', from: { x: 50, y: 100 }, to: { x: 300, y: 100 } }])
  expect(at(pixels, 150, 100)).toEqual(LINE)
  expect(at(pixels, 299, 100)).toEqual(LINE)
  const column = (x: number) => Array.from({ length: 200 }, (_, y) => at(pixels, x, y)).filter(([, green]) => green! < 255).length
  // A cabeça é mais larga que a haste, e só existe na ponta.
  expect(column(290)).toBeGreaterThan(column(60))
  expect(at(pixels, 310, 100)).toEqual(WHITE)
})

it('mantém a proporção da linha em imagens grandes e ignora o que sai da imagem', () => {
  expect([lineWidth(390), lineWidth(1920), lineWidth(4000)]).toEqual([3, 5, 10])
  const pixels = white(10, 10)
  paint(pixels, [{ kind: 'cobrir', from: { x: -50, y: -50 }, to: { x: 500, y: 500 } }, { kind: 'seta', from: { x: -9, y: 5 }, to: { x: 90, y: 5 } }])
  expect(pixels.data).toHaveLength(400)
  expect(at(pixels, 0, 0)).toEqual(COVER)
  expect(isDrawn({ kind: 'seta', from: { x: 1, y: 1 }, to: { x: 2, y: 2 } })).toBe(false)
})
