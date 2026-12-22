/** Marcas sobre uma captura, em pixels da imagem original. */
export type MarkKind = 'caixa' | 'seta' | 'cobrir'

export const MARK_LABEL: Record<MarkKind, string> = { caixa: 'Caixa', seta: 'Seta', cobrir: 'Cobrir' }

export interface Point {
  x: number
  y: number
}

export interface Mark {
  kind: MarkKind
  from: Point
  to: Point
}

/** Mesmo formato do ImageData do navegador: quatro bytes por ponto. */
export interface Pixels {
  width: number
  height: number
  data: Uint8Array | Uint8ClampedArray
}

const LINE = [200, 64, 56] as const
const COVER = [38, 42, 46] as const

/** A espessura acompanha a imagem, para a marca aparecer igual em telas grandes e pequenas. */
export const lineWidth = (width: number): number => Math.max(3, Math.round(width / 400))

/** Um clique sem arrastar não vira marca. */
export const isDrawn = ({ from, to }: Mark): boolean => Math.hypot(to.x - from.x, to.y - from.y) >= 4

/** Desenha as marcas nos próprios pixels, na ordem em que foram feitas. */
export function paint(pixels: Pixels, marks: Mark[]): void {
  for (const { kind, from, to } of marks) {
    if (kind === 'cobrir') cover(pixels, from, to)
    else for (const [start, end] of kind === 'caixa' ? box(from, to) : arrow(from, to, lineWidth(pixels.width))) segment(pixels, start, end)
  }
}

/** Troca cada ponto da área por uma cor opaca. Arredonda para fora: nenhum ponto tocado pela área fica à mostra. */
function cover({ width, height, data }: Pixels, a: Point, b: Point): void {
  const left = Math.max(0, Math.floor(Math.min(a.x, b.x)))
  const right = Math.min(width, Math.ceil(Math.max(a.x, b.x)))
  const top = Math.max(0, Math.floor(Math.min(a.y, b.y)))
  const bottom = Math.min(height, Math.ceil(Math.max(a.y, b.y)))
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) data.set([...COVER, 255], (y * width + x) * 4)
}

type Segment = [Point, Point]

function box(a: Point, b: Point): Segment[] {
  const corners = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }]
  return corners.map((corner, index) => [corner, corners[(index + 1) % 4]!])
}

function arrow(from: Point, to: Point, line: number): Segment[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const head = Math.min(line * 6, length / 2)
  const back = Math.atan2(from.y - to.y, from.x - to.x)
  const wing = (turn: number): Segment => [to, { x: to.x + head * Math.cos(back + turn), y: to.y + head * Math.sin(back + turn) }]
  return [[from, to], wing(0.5), wing(-0.5)]
}

function segment({ width, height, data }: Pixels, a: Point, b: Point): void {
  const radius = lineWidth(width) / 2
  const reach = radius + 1
  const size = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
  const right = Math.min(width - 1, Math.ceil(Math.max(a.x, b.x) + reach))
  const bottom = Math.min(height - 1, Math.ceil(Math.max(a.y, b.y) + reach))
  for (let y = Math.max(0, Math.floor(Math.min(a.y, b.y) - reach)); y <= bottom; y++) {
    for (let x = Math.max(0, Math.floor(Math.min(a.x, b.x) - reach)); x <= right; x++) {
      const at = size && Math.min(1, Math.max(0, ((x + 0.5 - a.x) * (b.x - a.x) + (y + 0.5 - a.y) * (b.y - a.y)) / size))
      const distance = Math.hypot(x + 0.5 - a.x - at * (b.x - a.x), y + 0.5 - a.y - at * (b.y - a.y))
      // A borda da linha mistura com o fundo, para não ficar serrilhada.
      const strength = Math.min(1, Math.max(0, radius + 0.5 - distance))
      if (!strength) continue
      const index = (y * width + x) * 4
      LINE.forEach((value, channel) => (data[index + channel] = Math.round(data[index + channel]! * (1 - strength) + value * strength)))
      data[index + 3] = 255
    }
  }
}
