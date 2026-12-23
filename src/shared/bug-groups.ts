import { appPlace } from './app-bug'
import { withoutParameters } from './bug-list'
import { SEVERITIES, SEVERITY_LABEL, type Bug } from './types'

export const GROUPINGS = { execucao: 'Execução', pagina: 'Página', severidade: 'Severidade', data: 'Data' } as const
export type Grouping = keyof typeof GROUPINGS

export interface BugGroup {
  key: string
  title: string
  bugs: Bug[]
}

const dayOf = (iso: string) => new Date(iso).toLocaleDateString('pt-BR')

function pageOf(url: string): string {
  if (!URL.canParse(url)) return url || 'Sem página'
  const { host, pathname } = new URL(url)
  return host + pathname
}

/** Cada execução de agente, cada teste e os relatos manuais de cada dia. */
function runOf({ origin, evidence: { test }, createdAt }: Bug): [key: string, title: string] {
  if (origin) return [`agente ${origin.run}`, `Agente: ${withoutParameters(origin.name)}`]
  // Um teste de outro perfil chega sem número: vale o nome.
  if (test) return [`teste ${test.id || `${test.feature} ${test.name}`}`, `Teste: ${test.name}`]
  return [`dia ${dayOf(createdAt)}`, `Relatos de ${dayOf(createdAt)}`]
}

function groupOf(bug: Bug, by: Grouping): [key: string, title: string] {
  if (by === 'execucao') return runOf(bug)
  if (by === 'severidade') return [bug.severity, SEVERITY_LABEL[bug.severity]]
  const name = by === 'data' ? dayOf(bug.createdAt) : bug.evidence.app ? appPlace(bug.evidence.app) : pageOf(bug.evidence.pageUrl)
  return [name, name]
}

const newest = ({ bugs }: BugGroup) => bugs.reduce((last, { createdAt }) => (createdAt > last ? createdAt : last), '')

/** Dentro do grupo, mantém a ordem recebida. Os grupos vão do bug mais novo ao mais antigo, e a severidade, da mais grave à menos grave. */
export function groupBugs(bugs: Bug[], by: Grouping): BugGroup[] {
  const groups = new Map<string, BugGroup>()
  for (const bug of bugs) {
    const [key, title] = groupOf(bug, by)
    const group = groups.get(key)
    if (group) group.bugs.push(bug)
    else groups.set(key, { key, title, bugs: [bug] })
  }
  const list = [...groups.values()]
  return by === 'severidade' ? list.sort((a, b) => SEVERITIES.indexOf(b.bugs[0]!.severity) - SEVERITIES.indexOf(a.bugs[0]!.severity)) : list.sort((a, b) => newest(b).localeCompare(newest(a)))
}
