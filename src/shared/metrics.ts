import { addUse, type TokenUse } from './budget'
import { HISTORY_SIZE, isUnstable } from './history'
import { SEVERITIES, type Run, type Severity } from './types'

/** Registros do período, como estão no banco. */
export interface History {
  runs: Run[]
  /** Testes que ainda existem. */
  tests: { id: number; name: string }[]
  bugs: { severity: Severity; createdAt: string }[]
}

export interface DayCount {
  /** Data local, AAAA-MM-DD. */
  day: string
  passed: number
  failed: number
}

export interface TestHealth {
  id: number
  name: string
  runs: number
  failed: number
  averageMs: number
  unstable: boolean
}

export interface Metrics {
  testRuns: number
  passed: number
  /** De 0 a 1, ou null sem execução. */
  passRate: number | null
  days: DayCount[]
  bugs: number
  severities: { severity: Severity; count: number }[]
  aiRuns: number
  /** Soma dos custos informados, ou null quando nenhum foi. */
  costUsd: number | null
  /** Execuções com IA sem custo informado. */
  unpriced: number
  /** Tokens das execuções em que o consumo é uma estimativa pelo texto trocado. */
  estimatedTokens: number
  /** Soma do consumo informado, ou null quando nenhuma conexão informou. */
  usage: TokenUse | null
  /** Testes executados no período, dos que mais falham para os que menos falham. */
  health: TestHealth[]
}

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** Meia-noite local do primeiro dia do período, contando hoje. */
export function periodStart(days: number, now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1)
}

/** Separa o período pedido do período de mesma duração logo antes dele. */
export function splitPeriods({ runs, tests, bugs }: History, days: number, now = new Date()): { current: History; previous: History } {
  const start = periodStart(days, now).toISOString()
  return {
    current: { tests, runs: runs.filter(({ startedAt }) => startedAt >= start), bugs: bugs.filter(({ createdAt }) => createdAt >= start) },
    previous: { tests, runs: runs.filter(({ startedAt }) => startedAt < start), bugs: bugs.filter(({ createdAt }) => createdAt < start) },
  }
}

/** Soma os dias em grupos de sete que terminam hoje. O primeiro grupo pode ser menor. */
export function byWeek(days: DayCount[]): (DayCount & { last: string })[] {
  const first = days.length % 7
  const starts = [...(first ? [0] : []), ...Array.from({ length: Math.floor(days.length / 7) }, (_, index) => first + index * 7)]
  return starts.map((start, index) => {
    const group = days.slice(start, starts[index + 1])
    const sum = (key: 'passed' | 'failed') => group.reduce((total, day) => total + day[key], 0)
    return { day: group[0]!.day, last: group.at(-1)!.day, passed: sum('passed'), failed: sum('failed') }
  })
}

function testHealth({ runs, tests }: Pick<History, 'runs' | 'tests'>): TestHealth[] {
  const byTest = new Map<number, Run[]>()
  for (const run of runs) {
    if (run.kind !== 'teste' || run.testId === undefined) continue
    const own = byTest.get(run.testId)
    if (own) own.push(run)
    else byTest.set(run.testId, [run])
  }
  return tests
    .flatMap(({ id, name }): TestHealth[] => {
      const own = byTest.get(id)
      if (!own) return []
      // Mesma regra da página Testes: as execuções mais novas, e só as que têm navegador ou aparelho registrado.
      const recent = own.slice(0, HISTORY_SIZE).flatMap(({ browser, device, environment = '', ...run }) => (browser || device ? [{ ...run, browser, ...(device ? { device } : {}), environment }] : []))
      return [{
        id,
        name,
        runs: own.length,
        failed: own.filter(({ ok }) => !ok).length,
        averageMs: own.reduce((sum, { durationMs }) => sum + durationMs, 0) / own.length,
        unstable: isUnstable(recent),
      }]
    })
    .sort((a, b) => b.failed / b.runs - a.failed / a.runs || b.failed - a.failed || Number(b.unstable) - Number(a.unstable) || b.averageMs - a.averageMs)
}

export function summarize({ runs, tests: existing, bugs }: History, days: number, now = new Date()): Metrics {
  const start = periodStart(days, now)
  const byDay = new Map<string, DayCount>()
  for (let index = 0; index < days; index++) {
    const day = dayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + index))
    byDay.set(day, { day, passed: 0, failed: 0 })
  }
  const tests = runs.filter(({ kind }) => kind === 'teste')
  for (const run of tests) {
    const count = byDay.get(dayKey(new Date(run.startedAt)))
    if (count) count[run.ok ? 'passed' : 'failed']++
  }
  const passed = tests.filter(({ ok }) => ok).length
  const ai = runs.filter(({ kind }) => kind !== 'teste')
  const priced = ai.flatMap(({ costUsd }) => (costUsd === null ? [] : [costUsd]))
  return {
    testRuns: tests.length,
    passed,
    passRate: tests.length ? passed / tests.length : null,
    days: [...byDay.values()],
    bugs: bugs.length,
    severities: SEVERITIES.toReversed().map((severity) => ({ severity, count: bugs.filter((bug) => bug.severity === severity).length })),
    aiRuns: ai.length,
    costUsd: priced.length ? priced.reduce((sum, cost) => sum + cost, 0) : null,
    unpriced: ai.length - priced.length,
    estimatedTokens: ai.reduce((sum, { estimatedTokens = 0 }) => sum + estimatedTokens, 0),
    usage: ai.reduce<TokenUse | undefined>((sum, { usage }) => addUse(sum, usage), undefined) ?? null,
    health: testHealth({ runs, tests: existing }),
  }
}

/** Topo do eixo: o menor valor redondo que cabe tudo e divide ao meio em número inteiro. */
export function axisTop(max: number): number {
  for (let scale = 1; ; scale *= 10) {
    for (const step of [2, 4, 6, 8, 10]) if (step * scale >= max) return step * scale
  }
}
