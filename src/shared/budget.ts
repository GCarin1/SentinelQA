import type { ConnectorId } from './connectors'

/** Português dá menos caracteres por token que o inglês. O valor é prudente: superestimar corta um pouco mais, subestimar estoura o teto. */
const CHARS_PER_TOKEN = 3
export const estimateTokens = (text: string): number => Math.ceil(text.length / CHARS_PER_TOKEN)
export const charsFor = (tokens: number): number => tokens * CHARS_PER_TOKEN

export const MIN_CONTEXT = 10_000
export const MAX_CONTEXT = 150_000

/** Teto de tokens de cada pedido de IA. */
export interface ContextLimits {
  remote: number
  /** Um modelo no próprio computador tem menos memória. */
  local: number
}
export const DEFAULT_LIMITS: ContextLimits = { remote: 15_000, local: 10_000 }

export const limitFor = ({ remote, local }: ContextLimits, connector: ConnectorId): number => (connector === 'ollama' || connector === 'lmstudio' ? local : remote)

export function checkLimits(limits: ContextLimits): ContextLimits {
  for (const value of [limits.remote, limits.local])
    if (!Number.isInteger(value) || value < MIN_CONTEXT || value > MAX_CONTEXT)
      throw new Error(`O limite vai de ${MIN_CONTEXT.toLocaleString('pt-BR')} a ${MAX_CONTEXT.toLocaleString('pt-BR')} tokens por pedido.`)
  return { remote: limits.remote, local: limits.local }
}

/** Tamanho dos pedidos de uma execução, estimado pelo texto. */
export interface ContextUse {
  limit: number
  calls: number
  largest: number
  /** Tokens de cada parte, somados em todos os pedidos. */
  parts: Record<string, number>
}

export interface Item {
  text: string
  /** Versão curta, para a IA saber que existe quando o texto não cabe. */
  short?: string
  /** Título do grupo, escrito uma vez antes dos itens seguidos dele. */
  head?: string
  /** Multiplica a relevância. O que uma pessoa decidiu vale mais. */
  weight?: number
}

/** Prefixo da palavra: "fatura" e "faturas" são a mesma coisa para a busca. */
const stems = (text: string) =>
  new Set(
    (
      text
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .match(/[\p{L}\d]{3,}/gu) ?? []
    ).map((word) => word.slice(0, 6)),
  )

/** Quanto cada texto tem a ver com o pedido. Uma palavra que quase todos têm conta pouco. */
export function relevance(texts: string[], goal: string): number[] {
  const wanted = stems(goal)
  const found = texts.map((text) => [...stems(text)].filter((word) => wanted.has(word)))
  const uses = new Map<string, number>()
  for (const word of found.flat()) uses.set(word, (uses.get(word) ?? 0) + 1)
  return found.map((words) => words.reduce((sum, word) => sum + Math.log(1 + texts.length / uses.get(word)!), 0))
}

export interface Picked {
  text: string
  /** Itens que ficaram de fora ou só com a versão curta. */
  left: number
}

const sizeOf = ({ head }: Item, text: string) => text.length + (head ? head.length + 2 : 0) + 2
export const fullSize = (items: Item[]): number => items.reduce((sum, item) => sum + sizeOf(item, item.text), 0)

/** Escolhe o que cabe, do mais ao menos ligado ao pedido, e devolve na ordem original. */
export function pick(items: Item[], goal: string, room: number): Picked {
  const chosen = new Map<number, string>()
  let free = room
  const put = (index: number, text: string, floor = 0) => {
    const item = items[index]!
    const before = chosen.get(index)
    const cost = sizeOf(item, text) - (before === undefined ? 0 : sizeOf(item, before))
    if (cost > free - floor) return
    free -= cost
    chosen.set(index, text)
  }
  if (fullSize(items) <= room) items.forEach(({ text }, index) => chosen.set(index, text))
  else {
    const scores = relevance(items.map(({ head = '', text }) => `${head} ${text}`), goal)
    const order = items.map((_, index) => index).sort((a, b) => scores[b]! * (items[b]!.weight ?? 1) - scores[a]! * (items[a]!.weight ?? 1) || a - b)
    // Os que têm a ver com o pedido vão inteiros e deixam um quarto para o nome dos demais: saber que existem evita refazer.
    const reserve = items.some(({ short }) => short !== undefined) ? room / 4 : 0
    order.filter((index) => scores[index]! > 0).forEach((index) => put(index, items[index]!.text, reserve))
    order.forEach((index) => !chosen.has(index) && items[index]!.short !== undefined && put(index, items[index]!.short!))
    order.forEach((index) => put(index, items[index]!.text))
  }
  let head: string | undefined
  const text = items
    .flatMap((item, index) => {
      const kept = chosen.get(index)
      if (kept === undefined) return []
      const title = item.head !== head && item.head ? `${item.head}\n` : ''
      head = item.head
      return [title + kept]
    })
    .join('\n')
  return { text, left: items.filter((item, index) => chosen.get(index) !== item.text).length }
}

/** Divide o espaço entre os blocos pelo peso. O que um bloco pequeno não usa vai para os outros. */
export function share(sizes: number[], weights: number[], room: number): number[] {
  const out = sizes.map(() => 0)
  let open = sizes.map((_, index) => index)
  let free = Math.max(0, room)
  while (open.length) {
    const total = open.reduce((sum, index) => sum + weights[index]!, 0)
    const fits = open.filter((index) => sizes[index]! <= (free * weights[index]!) / total)
    if (!fits.length) {
      for (const index of open) out[index] = Math.floor((free * weights[index]!) / total)
      break
    }
    for (const index of fits) out[index] = sizes[index]!
    free -= fits.reduce((sum, index) => sum + sizes[index]!, 0)
    open = open.filter((index) => !fits.includes(index))
  }
  return out
}
