import { isUnstable, passedOnRetry, type PastRun } from './history'
import type { TestCase } from './steps'

export const RESULTS = { falhou: 'Falhou', instavel: 'Instável', 'nao-executado': 'Não executado', passou: 'Passou' } as const
export type Result = keyof typeof RESULTS

/** Um teste que falhou agora pede atenção antes de um que só oscila. */
export function resultOf({ lastRun }: Pick<TestCase, 'lastRun'>, past: PastRun[]): Result {
  if (!lastRun) return 'nao-executado'
  if (!lastRun.ok) return 'falhou'
  return passedOnRetry(lastRun) || isUnstable(past) ? 'instavel' : 'passou'
}

/** Um teste que falhou e também oscila entra nos dois filtros. */
export const matchesResult = (test: Pick<TestCase, 'lastRun'>, past: PastRun[], result: Result): boolean =>
  resultOf(test, past) === result || (result === 'instavel' && test.lastRun !== null && (passedOnRetry(test.lastRun) || isUnstable(past)))

const ORDER = Object.keys(RESULTS)

/** O que pede atenção vem primeiro. Entre iguais, o executado há menos tempo. */
export const sortTests = (tests: TestCase[], history: Record<number, PastRun[]>): TestCase[] =>
  tests.toSorted(
    (a, b) =>
      ORDER.indexOf(resultOf(a, history[a.id] ?? [])) - ORDER.indexOf(resultOf(b, history[b.id] ?? [])) ||
      (b.lastRun?.startedAt ?? '').localeCompare(a.lastRun?.startedAt ?? '') ||
      b.id - a.id,
  )
