import type { Goals } from './preferences'

/** Aprovação com uma casa, cortada e não arredondada: 94,96% não aparece como uma meta de 95% atingida. */
export function shownRate(passed: number, runs: number): string {
  const tenths = Math.floor((passed * 1000) / runs)
  return `${Math.floor(tenths / 10)}${tenths % 10 ? `,${tenths % 10}` : ''}%`
}

/** Compara o valor real. Null é sem meta ou sem execução. */
export const passMet = ({ pass }: Goals, passed: number, runs: number): boolean | null => (pass === null || runs === 0 ? null : passed * 100 >= pass * runs)
export const unstableMet = ({ unstable }: Goals, total: number, runs: number): boolean | null =>
  unstable === null || runs === 0 ? null : total <= unstable

export const unstableGoal = (limit: number): string => (limit === 0 ? 'A meta é nenhum.' : `A meta é até ${limit}.`)
