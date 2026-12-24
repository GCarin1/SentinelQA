import { IMPACTS, type AccessibilityIssue, type Impact } from './accessibility'
import type { AndroidFrame, AppElement, AppScreen, Box } from './android'
import { maskText } from './mask'

/** Captura da tela, com quatro bytes por ponto: azul, verde, vermelho e transparência. */
export interface Pixels {
  data: Uint8Array
  width: number
  height: number
}

/** O problema aponta o elemento pelo número dele na tela lida. */
export interface AppIssue extends AccessibilityIssue {
  elements: number[]
}

/** A verificação e a tela parada em que ela foi feita. */
export interface AppCheck {
  frame: AndroidFrame
  screen: AppScreen
  issues: AppIssue[]
  /** Falso quando a imagem não pôde ser lida, como em uma tela protegida. */
  contrast: boolean
}

interface Rule {
  impact: Impact
  title: string
  description: string
}

const RULES = {
  'sem-nome': { impact: 'critical', title: 'O que se toca precisa ter um nome', description: 'O leitor de tela anuncia só "botão", e a pessoa não sabe o que ele faz. WCAG 4.1.2, nível A.' },
  'campo-sem-rotulo': { impact: 'critical', title: 'O campo precisa ter um rótulo', description: 'Um texto ao lado do campo não chega ao leitor de tela se não estiver ligado a ele. WCAG 1.3.1 e 4.1.2, nível A.' },
  'nome-de-arquivo': { impact: 'serious', title: 'A descrição da imagem é o nome de um arquivo', description: 'O leitor de tela lê o nome do arquivo em voz alta, sem dizer o que a imagem mostra. WCAG 1.1.1, nível A.' },
  'contraste-baixo': { impact: 'serious', title: 'O texto tem pouco contraste com o fundo', description: 'Quem tem baixa visão, ou usa o celular no sol, não consegue ler. Medido na captura da tela, com margem para erro. WCAG 1.4.3, nível AA.' },
  'toque-minimo': { impact: 'serious', title: 'A área de toque é pequena demais', description: 'Menos de 24 dp em um dos lados é difícil de acertar para quem tem tremor ou usa o celular com uma mão. WCAG 2.5.8, nível AA.' },
  'toque-pequeno': { impact: 'moderate', title: 'A área de toque é menor que o recomendado', description: 'O Android recomenda ao menos 48 por 48 dp.' },
  'nome-repetido': { impact: 'minor', title: 'Elementos diferentes têm o mesmo nome', description: 'No leitor de tela, eles são anunciados do mesmo jeito. Confira se a pessoa consegue saber qual é qual.' },
} satisfies Record<string, Rule>
type RuleId = keyof typeof RULES

const FILE = /\.(png|jpe?g|svg|webp|gif|bmp)$|^(ic|img|btn|icon|image|imagem|drawable)[_-]\w+$/i
/** Um texto de 18 pt ou mais pode ter menos contraste. O Android não informa a letra, e a altura da linha a limita. */
const LARGE = 30

const channel = (value: number) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4)
const brightness = (color: number) => 0.2126 * channel((color >> 16) & 255) + 0.7152 * channel((color >> 8) & 255) + 0.0722 * channel(color & 255)
export const contrastOf = (one: number, other: number): number => {
  const [light, dark] = [brightness(one), brightness(other)].sort((a, b) => b - a) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}
const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`

/** Cor da letra e do fundo em um pedaço da tela. Null quando o fundo não é liso, como em uma foto, ou não há letra à vista. */
export function colorsIn({ data, width, height }: Pixels, box: Box): { text: number; back: number; ratio: number } | null {
  const [left, top] = [Math.max(0, box.x), Math.max(0, box.y)]
  const [right, bottom] = [Math.min(width, box.x + box.width), Math.min(height, box.y + box.height)]
  const count = new Map<number, number>()
  let total = 0
  for (let y = top; y < bottom; y++)
    for (let x = left; x < right; x++, total++) {
      const at = (y * width + x) * 4
      const color = (data[at + 2]! << 16) | (data[at + 1]! << 8) | data[at]!
      count.set(color, (count.get(color) ?? 0) + 1)
    }
  if (!total) return null
  const [back, most] = [...count].reduce((best, item) => (item[1] > best[1] ? item : best))
  if (most < total * 0.4) return null
  // A borda da letra mistura as duas cores: a letra é a cor mais distante do fundo que aparece mais de uma vez.
  let found: { text: number; ratio: number } | null = null
  for (const [text, times] of count) {
    if (times < Math.max(3, total * 0.001)) continue
    const ratio = contrastOf(text, back)
    if (ratio > (found?.ratio ?? 1.15)) found = { text, ratio }
  }
  return found && { ...found, back }
}

/** Problemas de acessibilidade que dá para ver na tela aberta, sem ligar o leitor de tela. */
export function checkApp({ elements }: AppScreen, app: string, density: number, pixels: Pixels | null): AppIssue[] {
  const dp = (size: number) => Math.round((size * 160) / density)
  const above = (element: AppElement): AppElement[] => {
    const list: AppElement[] = []
    for (let next = element.parent; next !== null; next = elements[next]!.parent) list.push(elements[next]!)
    return list
  }
  const sideways = (list: AppElement): boolean => {
    if (/Horizontal|Pager/.test(list.className)) return true
    const inside = elements.filter(({ parent }) => parent === list.id)
    return inside.length > 1 && inside.every(({ box }) => box.y === inside[0]!.box.y) && inside.some(({ box }) => box.x !== inside[0]!.box.x)
  }
  /** O Compose põe o rótulo dentro do próprio campo. */
  const named = (field: AppElement) => elements.some((item) => (item.text || item.description) && above(item).includes(field))
  const found = new Map<RuleId, { element: AppElement; summary: string }[]>()
  const add = (rule: RuleId, element: AppElement, summary: string) => found.set(rule, [...(found.get(rule) ?? []), { element, summary }])
  const names = new Map<string, AppElement[]>()
  const parents = new Set(elements.map(({ parent }) => parent))
  for (const element of elements) {
    const { box, kind, label, description, hint, active, enabled } = element
    if (element.package !== app || !box.width || !box.height) continue
    const around = above(element)
    // Uma página web dentro do aplicativo tem as suas próprias regras.
    if ([element, ...around].some(({ className }) => className.endsWith('WebView'))) continue
    if (description && FILE.test(description)) add('nome-de-arquivo', element, `Troque a descrição "${description}" por uma frase que diga o que a imagem mostra, ou a deixe vazia se ela só enfeita.`)
    if (active && kind === 'Campo' && !description && !hint && !named(element)) add('campo-sem-rotulo', element, 'Defina uma dica (hint) no campo. Se um rótulo já aponta para ele com labelFor, está certo: a leitura da tela não mostra essa ligação.')
    else if (active && kind !== 'Campo' && !label) add('sem-nome', element, 'Defina contentDescription com o que acontece ao tocar.')
    if (active && enabled) {
      const [wide, high] = [dp(box.width), dp(box.height)]
      // Um item cortado pela borda de uma lista é maior do que parece, e o toque em volta pode ser do elemento de fora.
      // Só conta a borda no sentido em que a lista rola: toda linha encosta nas laterais de uma lista vertical.
      const cut = around.some((item) => {
        if (!item.scrollable) return false
        const [at, size] = sideways(item) ? (['x', 'width'] as const) : (['y', 'height'] as const)
        return box[at] <= item.box[at] || box[at] + box[size] >= item.box[at] + item.box[size]
      })
      const covered = around.some((item) => item.active && dp(item.box.width) >= 48 && dp(item.box.height) >= 48)
      const small = Math.min(wide, high)
      if (small < 48 && !covered && !cut) add(small < 24 ? 'toque-minimo' : 'toque-pequeno', element, `Tem ${wide} por ${high} dp. Aumente o elemento ou o espaço interno (padding) até 48 por 48 dp.`)
      if (label && kind !== 'Campo') names.set(`${kind} ${label}`, [...(names.get(`${kind} ${label}`) ?? []), element])
    }
    if (pixels && enabled && element.text && !parents.has(element.id)) {
      const colors = colorsIn(pixels, box)
      const minimum = dp(box.height) >= LARGE ? 3 : 4.5
      // A suavização da letra clareia a cor: só acusa o que está claramente abaixo.
      if (colors && colors.ratio < minimum * 0.9) add('contraste-baixo', element, `Contraste de ${colors.ratio.toFixed(1).replace('.', ',')} para 1, com texto ${hex(colors.text)} sobre ${hex(colors.back)}. O mínimo é ${String(minimum).replace('.', ',')} para 1.`)
    }
  }
  for (const list of names.values()) if (list.length > 1) for (const element of list) add('nome-repetido', element, 'Inclua no nome o que diferencia este dos outros, como o item a que ele pertence.')
  return [...found]
    .map(([id, list]) => ({
      id,
      ...(RULES[id] as Rule),
      elements: list.slice(0, 50).map(({ element }) => element.id),
      nodes: list.slice(0, 50).map(({ element, summary }) => ({
        selector: String(element.id),
        html: maskText([element.kind, element.label && `"${element.label}"`, element.resourceId.split('/').at(-1)].filter(Boolean).join(' ')).slice(0, 300),
        summary,
      })),
    }))
    .sort((a, b) => IMPACTS.indexOf(a.impact) - IMPACTS.indexOf(b.impact))
}
