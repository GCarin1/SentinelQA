import { expect, it, vi } from 'vitest'

vi.mock('../src/renderer/src/bridge', () => ({ sentinel: {}, messageOf: String }))
const { anchorAfter, nextAfter } = await import('../src/renderer/src/debugging')

const list = (...keys: number[]) => keys.map((key) => ({ key, step: { action: 'recarregar' as const } }))
const next = (before: number[], after: number[], anchor: number | null) => nextAfter(list(...after), anchorAfter(list(...before), list(...after), anchor))?.key

it('o próximo passo acompanha a edição da lista', () => {
  expect(next([1, 2, 3], [1, 2, 3], null)).toBe(1)
  expect(next([1, 2, 3], [1, 2, 9, 3], 2)).toBe(9)
  // Um passo novo antes do ponto não roda sozinho: a página já passou dali.
  expect(next([1, 2, 3], [1, 9, 2, 3], 2)).toBe(3)
  expect(next([1, 2, 3], [1, 3], 1)).toBe(3)
  expect(next([1, 2, 3], [1, 2], 2)).toBeUndefined()
})

it('tirar ou mover o último passo que rodou não muda o ponto da execução', () => {
  expect(next([1, 2, 3], [1, 3], 2)).toBe(3)
  expect(next([1, 2, 3], [2, 3], 1)).toBe(2)
  expect(next([1, 2, 3, 4], [1, 3, 4, 2], 2)).toBe(3)
})
