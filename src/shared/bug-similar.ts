import { reportsOf } from './bug-merge'
import { foldName } from './suites'
import type { Bug, Evidence } from './types'

const MAX_FOUND = 3
/** Quanto das palavras dos dois títulos precisa ser igual. */
const CLOSE = 0.7
const MIN_WORDS = 3

export type Likeness = 'chamada' | 'elemento' | 'titulo'
export const LIKENESS_TEXT: Record<Likeness, string> = {
  chamada: 'mesma chamada de API com falha',
  elemento: 'mesmo elemento da mesma tela',
  titulo: 'título muito parecido',
}

/** Em alguns sites a tela fica depois do #: /#/clientes e /#/pedidos são telas diferentes. */
const routeOf = (hash: string) => (/^#!?\//.test(hash) ? hash.split('?')[0]! : '')
const pathOf = (url: string) => (URL.canParse(url) ? new URL(url).pathname + routeOf(new URL(url).hash) : url.split(/[?#]/)[0]!)
/** Números e códigos no caminho mudam a cada registro: /pedidos/12 e /pedidos/98 são a mesma chamada. */
const shape = (url: string) => pathOf(url).split('/').map((part) => (/^\d+$|^[\da-f]{8}-[\da-f-]{27}$|^[\da-f]{24,}$/i.test(part) ? '*' : part.toLowerCase())).join('/')

const failed = (status: number | null) => status === null || status >= 400

/** As chamadas com falha de um relato. O status entra: um 404 e um 500 no mesmo endereço são defeitos diferentes. */
const callsOf = ({ request, apis = [] }: Evidence): string[] =>
  [...(request ? [request] : []), ...apis].filter(({ status }) => failed(status)).map(({ method, url, status }) => `${method} ${shape(url)} ${status ?? 'sem resposta'}`)

function elementOf({ element, app, pageUrl }: Evidence): string | null {
  if (app) return app.element ? `${app.package} ${app.activity} ${app.element.locator}` : null
  return element ? `${shape(pageUrl)} ${element.selector}` : null
}

const wordsOf = (title: string) => new Set(foldName(title).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2))

function closeTitles(a: string, b: string): boolean {
  const [one, other] = [wordsOf(a), wordsOf(b)]
  if (Math.min(one.size, other.size) < MIN_WORDS) return false
  const same = [...one].filter((word) => other.has(word)).length
  return same / (one.size + other.size - same) >= CLOSE
}

/** Tira do título o começo que o modelo do relato põe em todos. */
const withoutStart = (title: string, start: string) => (start && foldName(title).startsWith(foldName(start)) ? title.trim().slice(start.length) : title)

export interface Similar {
  bug: Bug
  why: Likeness
  /** Número do item parecido em um bug com vários. Ausente quando é o próprio bug. */
  item?: number
}

/** Bugs abertos que parecem o mesmo defeito, do motivo mais forte ao mais fraco. Compara só no computador. */
export function similarBugs(report: { title: string; evidence: Evidence }, bugs: readonly Bug[], start = ''): Similar[] {
  const calls = callsOf(report.evidence)
  const element = elementOf(report.evidence)
  const title = withoutStart(report.title, start)
  const order: Likeness[] = ['chamada', 'elemento', 'titulo']
  return bugs
    .filter(({ status }) => status === 'aberto')
    .flatMap((bug) => {
      const all = reportsOf(bug)
      const likeness: [Likeness, (other: (typeof all)[number]) => boolean][] = [
        ['chamada', ({ evidence }) => callsOf(evidence).some((call) => calls.includes(call))],
        ['elemento', ({ evidence }) => element !== null && elementOf(evidence) === element],
        ['titulo', (other) => closeTitles(title, withoutStart(other.title, start))],
      ]
      for (const [why, same] of likeness) {
        const at = all.findIndex(same)
        if (at >= 0) return [{ bug, why, ...(at > 0 && { item: at + 1 }) }]
      }
      return []
    })
    .sort((a, b) => order.indexOf(a.why) - order.indexOf(b.why) || b.bug.id - a.bug.id)
    .slice(0, MAX_FOUND)
}
