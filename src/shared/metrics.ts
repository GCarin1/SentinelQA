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
  /** Testes executados no período, dos que mais falham para os que menos falham. */
  health: TestHealth[]
}

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** Meia-noite local do primeiro dia do período, contando hoje. */
export function periodStart(days: number, now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1)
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
      // Mesma regra da página Testes: as execuções mais novas, e só as que têm navegador registrado.
      const recent = own.slice(0, HISTORY_SIZE).flatMap(({ browser, environment = '', ...run }) => (browser ? [{ ...run, browser, environment }] : []))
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
    health: testHealth({ runs, tests: existing }),
  }
}

/** Topo do eixo: o menor valor redondo que cabe tudo e divide ao meio em número inteiro. */
export function axisTop(max: number): number {
  for (let scale = 1; ; scale *= 10) {
    for (const step of [2, 4, 6, 8, 10]) if (step * scale >= max) return step * scale
  }
}
