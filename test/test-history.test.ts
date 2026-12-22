import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { Store } from '../src/main/store'
import { isUnstable, resultChanges, type PastRun } from '../src/shared/history'

const run = (ok: boolean, patch: Partial<PastRun> = {}): PastRun => ({ startedAt: '', durationMs: 1, ok, message: null, browser: 'chrome', environment: '', ...patch })

it('separa instabilidade de defeito corrigido e de diferença entre condições', () => {
  expect(isUnstable([])).toBe(false)
  expect(isUnstable([run(false), run(false), run(true), run(true)])).toBe(false)
  expect(isUnstable([run(true), run(false), run(true)])).toBe(true)
  const mixed = [run(true), run(false, { browser: 'firefox' }), run(true), run(false, { environment: 'Produção' }), run(true)]
  expect(resultChanges(mixed)).toBe(0)
})

it('traz as 10 últimas execuções de cada teste, da mais nova para a mais antiga', () => {
  const store = new Store(mkdtempSync(join(tmpdir(), 'historico-')))
  const add = (testId: number | undefined, minute: number) =>
    store.addRun({
      kind: 'teste', title: 't', startedAt: `2026-12-22T12:${String(minute).padStart(2, '0')}:00Z`, durationMs: 5, ok: true, message: null,
      connector: null, model: null, costUsd: null, browser: 'chrome', actions: [], ...(testId ? { testId, environment: 'Local' } : {}),
    })
  // Registro de uma versão anterior, sem o número do teste.
  add(undefined, 0)
  for (let minute = 1; minute <= 12; minute++) add(1, minute)
  add(2, 13)
  const history = store.testHistory()
  store.close()
  expect(Object.keys(history)).toEqual(['1', '2'])
  expect(history[1]!.map(({ startedAt }) => Number(startedAt.slice(14, 16)))).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3])
  expect(history[2]).toEqual([{ startedAt: '2026-12-22T12:13:00Z', durationMs: 5, ok: true, message: null, browser: 'chrome', environment: 'Local' }])
})
