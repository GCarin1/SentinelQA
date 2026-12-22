import { expect, it } from 'vitest'
import { axisTop, byWeek, periodStart, splitPeriods, summarize } from '../src/shared/metrics'
import { cachedShare } from '../src/shared/budget'
import type { Run } from '../src/shared/types'

const now = new Date(2026, 11, 22, 15)
const run = (patch: Partial<Run>): Run => ({
  id: 1, kind: 'teste', title: 't', startedAt: now.toISOString(), durationMs: 1, ok: true, message: null,
  connector: null, model: null, costUsd: null, browser: 'embutido', actions: [], ...patch,
})

it('soma por dia local, do primeiro ao último dia do período', () => {
  const first = periodStart(7, now)
  expect(first).toEqual(new Date(2026, 11, 16))
  const metrics = summarize(
    { runs: [run({}), run({ ok: false }), run({ startedAt: first.toISOString() })], tests: [], bugs: [{ severity: 'alta', createdAt: '' }] },
    7,
    now,
  )
  expect(metrics.days).toHaveLength(7)
  expect(metrics.days[0]).toEqual({ day: '2026-12-16', passed: 1, failed: 0 })
  expect(metrics.days[6]).toEqual({ day: '2026-12-22', passed: 1, failed: 1 })
  expect(metrics).toMatchObject({ testRuns: 3, passed: 2, bugs: 1, aiRuns: 0, costUsd: null })
  expect(metrics.passRate).toBeCloseTo(2 / 3)
  expect(metrics.severities.map(({ count }) => count)).toEqual([0, 1, 0, 0])
})

it('separa custo zero de custo não informado', () => {
  const agent = (costUsd: number | null) => run({ kind: 'agente', costUsd })
  expect(summarize({ runs: [agent(null)], tests: [], bugs: [] }, 7, now)).toMatchObject({ costUsd: null, unpriced: 1, passRate: null })
  expect(summarize({ runs: [agent(0), agent(null)], tests: [], bugs: [] }, 7, now)).toMatchObject({ costUsd: 0, unpriced: 1, aiRuns: 2 })
})

it('soma o consumo informado e não trata a ausência como zero', () => {
  const agent = (usage?: Run['usage']) => run({ kind: 'agente', ...(usage && { usage }) })
  const sum = (...runs: Run[]) => summarize({ runs, tests: [], bugs: [] }, 7, now).usage
  expect(sum(agent())).toBeNull()
  expect(sum(agent({ input: 100, output: 5 }), agent())).toEqual({ input: 100, output: 5 })
  expect(sum(agent({ input: 100, output: 5 }), agent({ input: 50, output: 1, cached: 40 }))).toEqual({ input: 150, output: 6, cached: 40, cacheInput: 50 })
  // Quem não fala de cache não entra na porcentagem.
  const mixed = sum(agent({ input: 50, output: 1, cached: 40 }), agent({ input: 100, output: 5 }), agent({ input: 50, output: 1, cached: 0 }))!
  expect(cachedShare(mixed)).toBe(0.4)
  expect(cachedShare({ input: 100, output: 5 })).toBeNull()
})

it('o eixo termina em número redondo', () => {
  expect([0, 1, 3, 5, 11, 41, 230].map(axisTop)).toEqual([2, 2, 4, 6, 20, 60, 400])
})

it('ordena os testes salvos pela taxa de falha e aponta os instáveis', () => {
  const of = (testId: number, results: boolean[], durationMs = 100) => results.map((ok) => run({ testId, ok, durationMs, environment: '' }))
  const runs = [...of(1, [true, true]), ...of(2, [true, false, true, true]), ...of(3, [false, false], 300), ...of(9, [false]), run({ ok: false })]
  const tests = [1, 2, 3, 4].map((id) => ({ id, name: `Teste ${id}` }))
  const { health, testRuns } = summarize({ runs, tests, bugs: [] }, 7, now)
  expect(health).toEqual([
    { id: 3, name: 'Teste 3', runs: 2, failed: 2, averageMs: 300, unstable: false },
    { id: 2, name: 'Teste 2', runs: 4, failed: 1, averageMs: 100, unstable: true },
    { id: 1, name: 'Teste 1', runs: 2, failed: 0, averageMs: 100, unstable: false },
  ])
  // Os totais continuam contando testes excluídos e registros antigos.
  expect(testRuns).toBe(10)
})

it('compara com o período anterior sem misturar os registros', () => {
  const start = periodStart(7, now)
  const before = new Date(start.getTime() - 1).toISOString()
  const history = { tests: [], runs: [run({}), run({ startedAt: start.toISOString() }), run({ startedAt: before })], bugs: [{ severity: 'alta' as const, createdAt: before }] }
  const { current, previous } = splitPeriods(history, 7, now)
  expect([current.runs.length, previous.runs.length, current.bugs.length, previous.bugs.length]).toEqual([2, 1, 0, 1])
})

it('agrupa por semana sem perder nenhuma execução', () => {
  const days = summarize({ runs: [run({}), run({ ok: false }), run({ startedAt: periodStart(90, now).toISOString() })], tests: [], bugs: [] }, 90, now).days
  const weeks = byWeek(days)
  expect(weeks).toHaveLength(13)
  expect(weeks[0]).toMatchObject({ day: days[0]!.day, passed: 1, failed: 0 })
  expect(weeks.at(-1)).toEqual({ day: '2026-12-16', last: '2026-12-22', passed: 1, failed: 1 })
  expect(byWeek(days.slice(-7))).toHaveLength(1)
})
