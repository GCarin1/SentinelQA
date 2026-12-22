/** Cor com canais de 0 a 255 e opacidade de 0 a 1. */
export type Rgba = [number, number, number, number]
type Sides = [number, number, number, number]

/** Por que não dá para saber a cor que está atrás do texto. */
const REASONS = {
  imagem: 'O texto está sobre uma imagem ou um degradê.',
  transparente: 'O elemento, ou o que está atrás dele, é parcialmente transparente.',
  efeito: 'Um efeito visual, como filtro ou mistura de cores, muda as cores deste elemento.',
  desconhecido: 'A cor atrás do texto não está definida na página.',
  fora: 'O texto está fora da tela ou coberto. Role a página até ele e meça de novo.',
}

/** O que o elemento mede e a pilha de cores atrás do texto dele, da frente para o fundo. */
export interface RawMeasures {
  box: { x: number; y: number; width: number; height: number }
  margin: Sides
  border: Sides
  padding: Sides
  background: Rgba
  /** Null quando não há texto visível. */
  text: { color: Rgba; family: string; size: number; weight: number; line: string; layers: (Rgba | keyof typeof REASONS)[] } | null
}

export interface Contrast {
  ratio: number
  /** Mínimo do nível AA da WCAG para o tamanho do texto. */
  needed: 3 | 4.5
  passes: boolean
}

export interface ElementMeasures extends Omit<RawMeasures, 'text'> {
  name: string
  selector: string
  tag: string
  font: { family: string; size: number; weight: number; line: string; color: Rgba } | null
  contrast: Contrast | null
  /** Por que o contraste não foi calculado. */
  reason: string | null
}

const WHITE: Rgba = [255, 255, 255, 1]

/** Cor da frente sobre um fundo opaco. */
const over = ([r, g, b, a]: Rgba, [br, bg, bb]: Rgba): Rgba => [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a), 1]

function luminance([r, g, b]: Rgba): number {
  const [x, y, z] = [r, g, b].map((channel) => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * x + 0.7152 * y + 0.0722 * z
}

/** Razão de contraste da WCAG 2, de 1 a 21, sem arredondar. */
export function contrastRatio(a: Rgba, b: Rgba): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

/** Texto grande tem 24 px, ou 18,66 px em negrito, e aceita um contraste menor. */
const isLarge = (size: number, weight: number) => size >= 24 || (size >= 18.66 && weight >= 700)

export function textContrast({ color, size, weight, layers }: NonNullable<RawMeasures['text']>): { contrast: Contrast | null; reason: string | null } {
  const solid: Rgba[] = []
  for (const layer of layers) {
    if (typeof layer === 'string') return { contrast: null, reason: REASONS[layer] }
    solid.push(layer)
    if (layer[3] === 1) break
  }
  const background = solid.reduceRight((below, layer) => over(layer, below), WHITE)
  const ratio = contrastRatio(over(color, background), background)
  const needed = isLarge(size, weight) ? 3 : 4.5
  return { contrast: { ratio, needed, passes: ratio >= needed }, reason: null }
}

export function toMeasures({ text, ...rest }: RawMeasures, { name, selector, tag }: Pick<ElementMeasures, 'name' | 'selector' | 'tag'>): ElementMeasures {
  const { contrast, reason } = text ? textContrast(text) : { contrast: null, reason: 'O elemento não tem texto.' }
  return { ...rest, name, selector, tag, font: text && { family: text.family, size: text.size, weight: text.weight, line: text.line, color: text.color }, contrast, reason }
}

const number = (value: number) => String(Math.round(value * 100) / 100).replace('.', ',')

export function colorText([r, g, b, a]: Rgba): string {
  if (a === 0) return 'transparente'
  const hex = `#${[r, g, b].map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`
  return a === 1 ? hex : `${hex}, ${Math.round(a * 100)}% opaca`
}

/** Em cima, direita, embaixo e esquerda, ou um valor só quando são iguais. */
const sidesText = (sides: Sides) =>
  sides.every((side) => side === sides[0]) ? `${number(sides[0])} px` : ['cima', 'direita', 'baixo', 'esquerda'].map((name, index) => `${name} ${number(sides[index]!)}`).join(', ') + ' px'

/** Arredonda para baixo: 4,499 não pode aparecer como 4,5 e reprovado. */
export const contrastText = ({ ratio, needed, passes }: Contrast): string =>
  `${number(Math.floor(ratio * 100) / 100)}:1, ${passes ? 'atende' : 'não atende'} ao mínimo de ${number(needed)}:1 (WCAG AA)`

export function measureFacts({ box, margin, border, padding, background, font, contrast, reason }: ElementMeasures): [string, string][] {
  return [
    ['Tamanho', `${number(box.width)} x ${number(box.height)} px`],
    ['Posição', `x ${number(box.x)}, y ${number(box.y)}`],
    ['Margem', sidesText(margin)],
    ['Borda', sidesText(border)],
    ['Preenchimento', sidesText(padding)],
    ...(font
      ? ([
          ['Fonte', font.family],
          ['Tamanho da fonte', `${number(font.size)} px, peso ${font.weight}`],
          ['Altura da linha', font.line],
          ['Cor do texto', colorText(font.color)],
        ] as [string, string][])
      : []),
    ['Cor de fundo', colorText(background)],
    ['Contraste', contrast ? contrastText(contrast) : `Não calculado. ${reason}`],
  ]
}

export const measuresText = (measures: ElementMeasures): string =>
  [`${measures.tag}: ${measures.name}`, `Seletor: ${measures.selector}`, ...measureFacts(measures).map(([label, value]) => `${label}: ${value}`)].join('\n')
