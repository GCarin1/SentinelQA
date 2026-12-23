import { matchAccepted, type Spot } from './accepted'
import type { Severity } from './types'

/** Problema conhecido que não derruba o teste. Vale só para os elementos que tinham o problema quando foi aceito. */
export interface Accepted {
  rule: string
  /** Nome do problema, para a lista não depender de uma execução. */
  title: string
  elements: string[]
  /** Marca do conteúdo de cada elemento. O endereço muda quando a página ganha outro parecido, e a marca não. */
  marks?: string[]
  reason: string
  by: string
  /** AAAA-MM-DD. */
  at: string
  /** Último dia em que vale. Ausente vale até alguém deixar de aceitar. */
  until?: string
}

export type ProblemKind = 'acessibilidade' | 'seguranca'
export const PROBLEM_KINDS: ProblemKind[] = ['acessibilidade', 'seguranca']

/** Uma verificação gravada antes da análise de segurança é de acessibilidade. */
export const kindOf = ({ kind }: { kind?: ProblemKind }): ProblemKind => kind ?? 'acessibilidade'

export interface ProblemElement {
  /** Onde está, na página ou na resposta. */
  place: string
  /** O que foi encontrado ali. */
  evidence: string
  fix: string
  mark?: string
}

/** Um problema que uma verificação encontrou durante um teste. */
export interface Problem {
  kind: ProblemKind
  /** Passo do teste, e o passo de dentro quando ele está em um fluxo. */
  step: number
  part?: number
  rule: string
  /** Critério que a regra confere, como "WCAG 4.1.2, nível A". */
  standard: string
  level: ProblemLevel
  title: string
  why: string
  elements: ProblemElement[]
  /** Quantos elementos há, mesmo os que não couberam na lista. */
  total: number
  /** Os que não couberam na lista. Aceitar vale para eles também. */
  rest?: Spot[]
  state: 'falha' | 'abaixo' | 'aceito'
  /** Por que está aceito. Em um problema que falha, é o aceite que venceu. */
  accepted?: Accepted
}

/** Do pior para o mais leve. */
export const PROBLEM_LEVELS = ['critico', 'serio', 'moderado', 'leve'] as const
export type ProblemLevel = (typeof PROBLEM_LEVELS)[number]
export const PROBLEM_LEVEL_LABEL: Record<ProblemLevel, string> = { critico: 'Crítico', serio: 'Sério', moderado: 'Moderado', leve: 'Leve' }
/** Uma falha é crítica ou alta. Um problema é crítico ou sério. */
export const levelLabel = (kind: ProblemKind, level: ProblemLevel): string =>
  kind === 'acessibilidade' ? PROBLEM_LEVEL_LABEL[level] : { critico: 'Crítica', serio: 'Alta', moderado: 'Média', leve: 'Baixa' }[level]
export const BUG_SEVERITY: Record<ProblemLevel, Severity> = { critico: 'critica', serio: 'alta', moderado: 'media', leve: 'baixa' }

export const reaches = (level: ProblemLevel, minimum: ProblemLevel): boolean => PROBLEM_LEVELS.indexOf(level) <= PROBLEM_LEVELS.indexOf(minimum)

/** Elementos guardados por problema. O resto só conta. */
const SHOWN = 50

export type Found = Omit<Problem, 'state' | 'accepted' | 'total' | 'rest' | 'step' | 'part'>

const spot = ({ place, mark }: Spot): Spot => ({ place, ...(mark ? { mark } : {}) })
const fit = (list: ProblemElement[]) => ({ elements: list.slice(0, SHOWN), total: list.length, ...(list.length > SHOWN ? { rest: list.slice(SHOWN).map(spot) } : {}) })
/** Todos os elementos de um problema, com os que não couberam na lista. */
export const spotsOf = ({ elements, rest = [] }: Pick<Problem, 'rest' | 'elements'>): Spot[] => [...elements, ...rest].map(spot)

const keyOf = ({ place, mark = '' }: Spot) => JSON.stringify([place, mark])

/** Separa cada problema no que falha, no que está abaixo do limite e no que foi aceito. */
export function judge(found: Found[], minimum: ProblemLevel, accepted: Accepted[], today: string): Omit<Problem, 'step' | 'part'>[] {
  return found
    .flatMap(({ elements, ...problem }) => {
      const make = (list: ProblemElement[], state: Problem['state'], by?: Accepted) =>
        list.length ? [{ ...problem, ...fit(list), state, ...(by ? { accepted: by } : {}) }] : []
      const own = accepted.filter(({ rule }) => rule === problem.rule)
      const valid = own.filter(({ until }) => !until || until >= today)
      const owners = matchAccepted(valid, elements)
      const open = elements.filter((_, index) => owners[index] === -1)
      // Só um aceite que venceu para todos os elementos explica a falha.
      const old = open.length ? matchAccepted(own, open) : []
      const expired = old.length && !old.includes(-1) ? own[old[0]!] : undefined
      return [
        ...make(open, reaches(problem.level, minimum) ? 'falha' : 'abaixo', expired),
        ...valid.flatMap((item, owner) =>
          make(
            elements.filter((_, index) => owners[index] === owner),
            'aceito',
            item,
          ),
        ),
      ]
    })
    .sort((a, b) => PROBLEM_LEVELS.indexOf(a.level) - PROBLEM_LEVELS.indexOf(b.level))
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** Mensagem do passo que falhou. Null quando nada derruba o teste. */
export function problemsMessage(problems: Pick<Problem, 'state' | 'title' | 'total'>[], minimum: ProblemLevel, kind: ProblemKind = 'acessibilidade'): string | null {
  const failing = problems.filter(({ state }) => state === 'falha')
  if (!failing.length) return null
  const total = failing.reduce((sum, item) => sum + item.total, 0)
  const names = failing.slice(0, 3).map(({ title }) => title)
  const rest = failing.length > 3 ? ` e mais ${failing.length - 3}` : ''
  const where = kind === 'acessibilidade' ? `de acessibilidade ${LIMIT[minimum]}, em ${plural(total, 'elemento', 'elementos')}` : `de segurança ${SECURITY_LIMIT[minimum]}`
  return `${plural(failing.length, 'problema', 'problemas')} ${where}: ${names.join('; ')}${rest}.`
}

/** Se um aceite feito depois da execução já vale para todos os elementos de um problema do resultado. */
export function acceptedNow(problem: Pick<Problem, 'rule' | 'rest' | 'elements'>, list: Accepted[] = [], today: string): boolean {
  const known = new Set(
    list
      .filter(({ rule, until }) => rule === problem.rule && (!until || until >= today))
      .flatMap(({ elements, marks }) => elements.map((place, index) => keyOf({ place, mark: marks?.[index] || undefined }))),
  )
  return spotsOf(problem).every((element) => known.has(keyOf(element)))
}

export const sameAccepted = (one: Accepted, other: Accepted | undefined): boolean =>
  !!other && (['rule', 'reason', 'by', 'at', 'until'] as const).every((name) => one[name] === other[name]) && JSON.stringify(one.elements) === JSON.stringify(other.elements)

export interface ProblemCount {
  /** Testes cuja última execução passou por uma verificação. */
  tests: number
  accepted: number
  levels: { level: ProblemLevel; count: number }[]
  /** Testes com algum problema não aceito. */
  failing: { id: number; name: string }[]
}

/** Problemas da última execução de cada teste. */
export function countProblems(kind: Problem['kind'], tests: { id: number; name: string; lastRun: { problems?: Problem[]; checked?: { kind?: ProblemKind }[] } | null }[]): ProblemCount {
  const runs = tests.flatMap(({ id, name, lastRun }) => (lastRun?.checked?.some((item) => kindOf(item) === kind) ? [{ id, name, problems: (lastRun.problems ?? []).filter((problem) => kindOf(problem) === kind) }] : []))
  const all = runs.flatMap(({ problems }) => problems)
  return {
    tests: runs.length,
    accepted: all.filter(({ state }) => state === 'aceito').length,
    levels: PROBLEM_LEVELS.map((level) => ({ level, count: all.filter((problem) => problem.level === level).length })),
    failing: runs.filter(({ problems }) => problems.some(({ state }) => state !== 'aceito')).map(({ id, name }) => ({ id, name })),
  }
}

/** Como o limite aparece em uma frase. */
export const LIMIT: Record<ProblemLevel, string> = {
  critico: 'de gravidade crítica',
  serio: 'de gravidade séria ou pior',
  moderado: 'de gravidade moderada ou pior',
  leve: 'de qualquer gravidade',
}

export const SECURITY_LIMIT: Record<ProblemLevel, string> = {
  critico: 'de gravidade crítica',
  serio: 'de gravidade alta ou pior',
  moderado: 'de gravidade média ou pior',
  leve: 'de qualquer gravidade',
}

/** Junta os problemas de várias linhas de exemplo, sem repetir um elemento. */
export function mergeProblems(rounds: Problem[][]): Problem[] {
  const all = new Map<string, Problem>()
  for (const problem of rounds.flat()) {
    const key = JSON.stringify([problem.kind, problem.step, problem.part, problem.rule, problem.state, problem.accepted?.at, problem.accepted?.reason])
    const known = all.get(key)
    if (!known) {
      all.set(key, problem)
      continue
    }
    const { rest = [], ...first } = known
    const list = [...known.elements, ...rest]
    // Dois elementos de uma mesma linha podem ter o mesmo endereço, e cada um conta.
    const seen = list.map(keyOf)
    const added = [...problem.elements, ...(problem.rest ?? [])].filter((element) => {
      const at = seen.indexOf(keyOf(element))
      if (at >= 0) seen.splice(at, 1)
      return at < 0
    })
    all.set(key, { ...first, ...fit([...list, ...added].map((element) => ({ evidence: '', fix: '', ...element }))) })
  }
  return [...all.values()].sort((a, b) => PROBLEM_LEVELS.indexOf(a.level) - PROBLEM_LEVELS.indexOf(b.level))
}

/** Dia local, para uma validade não vencer antes da meia-noite de quem a escolheu. */
export const localDay = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text))

/** Confere o que a pessoa escreveu ao aceitar um problema. */
export function checkAccepted({ rule, title, elements, marks, reason, by, at, until }: Accepted, today?: string): Accepted {
  if (!reason.trim()) throw new Error('Escreva o motivo.')
  if (!by.trim()) throw new Error('Informe quem aceita.')
  if (!rule || !elements.length) throw new Error('Este problema não tem um elemento para aceitar.')
  if (!isDay(at) || (until && !isDay(until))) throw new Error('A data não é válida.')
  if (until && today && until < today) throw new Error('A validade já passou. Escolha hoje ou depois.')
  return { rule, title, elements, ...(marks?.length ? { marks } : {}), reason: reason.trim(), by: by.trim(), at, ...(until ? { until } : {}) }
}

/** Texto que veio da página, em uma linha só: ele não pode virar título nem imagem do relato. */
const line = (text: string) => text.replace(/\s+/g, ' ').replaceAll('`', "'")

export function problemBugText({ kind, title, why, standard, rule, level, elements, total }: Problem): string {
  return [
    '### Resumo',
    why,
    '',
    `Gravidade: ${levelLabel(kind, level).toLowerCase()}. Regra ${rule}${standard ? `, ${standard}` : ''}.`,
    '',
    kind === 'seguranca' ? '### Evidência' : total === 1 ? '### Elemento' : `### Elementos (${total})`,
    ...elements.slice(0, 10).flatMap(({ place, evidence }) => [`- \`${line(place)}\``, ...(evidence ? [`  \`${line(evidence)}\``] : [])]),
    ...(total > 10 ? [`- e mais ${total - 10}`] : []),
    '',
    '### Como corrigir',
    ...[...new Set(elements.flatMap(({ fix }) => fix.split('\n')).filter(Boolean))].slice(0, 5).map((line) => `- ${line}`),
  ].join('\n')
}
