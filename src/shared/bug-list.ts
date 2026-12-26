import { APP_IMAGE, appPlace } from './app-bug'
import { SEVERITIES, type Bug, type BugStatus, type NetworkDetail, type Severity } from './types'

/** O que ainda pede trabalho é o que a página mostra primeiro. */
export const PENDING = 'pendentes'
export const ORIGINS = { agente: 'Agente', teste: 'Teste', manual: 'Manual' } as const
export type Origin = keyof typeof ORIGINS

export interface BugFilter {
  search: string
  status: BugStatus | typeof PENDING | ''
  severity: Severity | ''
  origin: Origin | ''
  kind: 'tela' | 'api' | ''
  /** Execução de um agente. */
  run: string | null
}

export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** A chamada com defeito. Um elemento apontado na tela vale mais do que a chamada que o acompanha. */
export const apiOf = ({ evidence }: Pick<Bug, 'evidence'>): NetworkDetail | null => (evidence.element ? null : evidence.request)

export const originOf = ({ origin, evidence }: Bug): Origin => (origin ? 'agente' : evidence.test ? 'teste' : 'manual')
export const originText = (bug: Bug): string =>
  bug.origin ? `Agente: ${withoutParameters(bug.origin.name)}` : bug.evidence.test ? `Teste: ${bug.evidence.test.name}` : 'Manual'

/** Tira os parâmetros dos endereços escritos em um texto: podem trazer dados sigilosos. */
export const withoutParameters = (text: string) => text.replace(/(https?:\/\/[^\s?#]+)[?#]\S*/gi, '$1')

const pathOf = (url: string) => (URL.canParse(url) ? new URL(url).pathname : url.split(/[?#]/)[0]!)

/** Onde o elemento está na primeira captura. Quando ela já é só o elemento, a posição na página não serve. */
export const markedBox = ({ images, evidence }: Pick<Bug, 'images' | 'evidence'>) =>
  images[0]?.name === 'pagina.png' ? (evidence.element?.box ?? null) : images[0]?.name === APP_IMAGE ? (evidence.app?.element?.box ?? null) : null

/** Página, tela do aplicativo ou API, sem os parâmetros do endereço. */
export function placeOf(bug: Pick<Bug, 'evidence'>): string {
  const api = apiOf(bug)
  if (bug.evidence.app) return appPlace(bug.evidence.app)
  return api ? `${api.method} ${pathOf(api.url)}` : pathOf(bug.evidence.pageUrl) || 'Sem página'
}

/** Do mais grave para o menos grave e, entre iguais, do mais novo para o mais antigo. */
export const sortBugs = (bugs: Bug[]): Bug[] =>
  bugs.toSorted((a, b) => SEVERITIES.indexOf(b.severity) - SEVERITIES.indexOf(a.severity) || b.createdAt.localeCompare(a.createdAt) || b.id - a.id)

const hasStatus = (bug: Bug, status: BugFilter['status']) => !status || (status === PENDING ? bug.status !== 'validado' : bug.status === status)

/** `kept` é o bug aberto, que não sai da lista quando muda de status. */
export function filterBugs(bugs: Bug[], { search, status, severity, origin, kind, run }: BugFilter, kept: number | null = null): Bug[] {
  const wanted = plain(search.trim())
  return bugs.filter(
    (bug) =>
      (bug.id === kept || hasStatus(bug, status)) &&
      (!severity || bug.severity === severity) &&
      (!origin || originOf(bug) === origin) &&
      (!kind || (apiOf(bug) !== null) === (kind === 'api')) &&
      (!run || [bug, ...bug.items].some(({ origin: from }) => from?.run === run)) &&
      plain([bug, ...bug.items].map((report) => `${report.title} ${bug.id} ${placeOf(report)}`).join('\n')).includes(wanted),
  )
}

/** Itens entre o último marcado e este, na ordem em que aparecem. */
export function rangeOf(ids: number[], from: number | null, to: number): number[] {
  const start = from === null ? -1 : ids.indexOf(from)
  const end = ids.indexOf(to)
  return start < 0 ? [to] : ids.slice(Math.min(start, end), Math.max(start, end) + 1)
}
