import { afterEach, expect, it, vi } from 'vitest'
import { Scheduler } from '../src/main/scheduler'
import { DEFAULT_SCHEDULE, describeBatch, nextRun } from '../src/shared/schedule'

const weekdays = { ...DEFAULT_SCHEDULE, enabled: true }
// 22/12/2026 é uma terça-feira.
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute)

it('acha o próximo horário entre os dias escolhidos', () => {
  expect(nextRun(weekdays, at(22, 7))).toEqual(at(22, 8))
  expect(nextRun(weekdays, at(22, 8))).toEqual(at(23, 8))
  expect(nextRun(weekdays, at(25, 9))).toEqual(at(28, 8))
  expect(nextRun({ ...weekdays, days: [2] }, at(22, 9))).toEqual(at(29, 8))
  expect(nextRun({ ...weekdays, days: [] }, at(22, 7))).toBeNull()
  expect(nextRun({ ...weekdays, time: '25:00' }, at(22, 7))).toBeNull()
  expect(nextRun(DEFAULT_SCHEDULE, at(22, 7))).toBeNull()
})

let scheduler: Scheduler | undefined
afterEach(() => scheduler?.stop())

it('dispara uma vez por horário, mesmo depois de o computador dormir', () => {
  let now = at(22, 7)
  const run = vi.fn()
  scheduler = new Scheduler(run, undefined, () => now)
  scheduler.set(weekdays)
  scheduler.tick()
  expect(run).not.toHaveBeenCalled()
  now = at(22, 8)
  // Salvar outra preferência bem na hora não pode pular a execução.
  scheduler.set({ ...weekdays })
  scheduler.tick()
  scheduler.tick()
  expect(run).toHaveBeenCalledTimes(1)
  // Dormiu por dois horários: executa uma vez ao acordar, não duas.
  now = at(24, 10)
  scheduler.tick()
  scheduler.tick()
  expect(run).toHaveBeenCalledTimes(2)
  scheduler.set({ ...weekdays, enabled: false })
  now = at(28, 9)
  scheduler.tick()
  expect(run).toHaveBeenCalledTimes(2)
})

it('com testes em andamento no horário, espera terminarem e executa uma vez', () => {
  let [now, free] = [at(22, 7), false]
  const run = vi.fn()
  scheduler = new Scheduler(run, () => free, () => now)
  scheduler.set(weekdays)
  now = at(22, 8)
  scheduler.tick()
  scheduler.tick()
  expect(run).not.toHaveBeenCalled()
  free = true
  now = at(22, 9)
  scheduler.tick()
  scheduler.tick()
  expect(run).toHaveBeenCalledTimes(1)
})

it('resume o resultado', () => {
  expect(describeBatch({ passed: 0, failed: [] })).toBe('Nenhum teste para executar.')
  expect(describeBatch({ passed: 1, failed: [] })).toBe('O teste passou.')
  expect(describeBatch({ passed: 3, failed: [] })).toBe('Os 3 testes passaram.')
  expect(describeBatch({ passed: 1, failed: ['a'] })).toBe('1 de 2 falhou: a.')
  expect(describeBatch({ passed: 1, failed: ['a', 'b', 'c', 'd'] })).toBe('4 de 5 falharam: a; b; c e mais 1.')
})
