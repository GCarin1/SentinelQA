import { foldName } from './suites'

export type FoundKind = 'pagina' | 'teste' | 'roteiro' | 'bug' | 'tela' | 'configuracao'
export const FOUND_LABEL: Record<FoundKind, string> = { pagina: 'Páginas', teste: 'Testes', roteiro: 'Testes manuais', bug: 'Bugs', tela: 'Telas', configuracao: 'Configurações' }

export interface Findable {
  kind: FoundKind
  /** Único dentro do tipo. */
  id: string
  label: string
  /** O que ajuda a distinguir, como o número e a funcionalidade. */
  detail: string
  /** Número pelo qual a pessoa chama o item. */
  number?: number
  /** Outras palavras que levam ao item, sem aparecer. */
  words?: string
}

const PER_KIND = 6

/** Os itens que têm todas as palavras, em grupos, com o nome antes do detalhe e o número exato em primeiro. */
export function searchAll<T extends Findable>(text: string, items: readonly T[]): { kind: FoundKind; items: T[]; more: number }[] {
  const wanted = foldName(text)
  const words = wanted.split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const number = /^#?(\d+)$/.exec(wanted)?.[1]
  const scored = items.flatMap((item) => {
    const label = foldName(item.label)
    const score =
      number !== undefined && item.number === Number(number) ? 0
      : label.startsWith(wanted) ? 1
      : words.every((word) => label.includes(word)) ? 2
      : words.every((word) => foldName(`${item.label} ${item.detail} ${item.words ?? ''}`).includes(word)) ? 3
      : null
    return score === null ? [] : [{ item, score }]
  })
  const kinds = (Object.keys(FOUND_LABEL) as FoundKind[]).flatMap((kind) => {
    const found = scored.filter(({ item }) => item.kind === kind).sort((a, b) => a.score - b.score)
    return found.length ? [{ kind, best: found[0]!.score, items: found.slice(0, PER_KIND).map(({ item }) => item), more: Math.max(0, found.length - PER_KIND) }] : []
  })
  return kinds.sort((a, b) => a.best - b.best).map(({ kind, items: shown, more }) => ({ kind, items: shown, more }))
}
