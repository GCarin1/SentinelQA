import { expect, it } from 'vitest'
import { axisTop, periodStart, summarize } from '../src/shared/metrics'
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
    { runs: [run({}), run({ ok: false }), run({ startedAt: first.toISOString() })], bugs: [{ severity: 'alta', createdAt: '' }] },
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
  expect(summarize({ runs: [agent(null)], bugs: [] }, 7, now)).toMatchObject({ costUsd: null, unpriced: 1, passRate: null })
  expect(summarize({ runs: [agent(0), agent(null)], bugs: [] }, 7, now)).toMatchObject({ costUsd: 0, unpriced: 1, aiRuns: 2 })
})

it('o eixo termina em número redondo', () => {
  expect([0, 1, 3, 5, 11, 41, 230].map(axisTop)).toEqual([2, 2, 4, 6, 20, 60, 400])
})
