import { expect, it } from 'vitest'
import { checkSteps } from '../src/shared/editing'
import { timeHistory } from '../src/shared/page-time'
import { describeStep, type Step } from '../src/shared/steps'

const time = (ms: number, limit = 2) => ({ metric: 'conteudo' as const, page: '/carrinho', ms, limit })

it('junta as medidas da mesma página, da mais antiga para a mais nova, e fica com a mais lenta de cada execução', () => {
  const runs = [
    { startedAt: 'c', times: [time(900), time(2400), { ...time(80), metric: 'servidor' as const }] },
    { startedAt: 'b' },
    { startedAt: 'a', times: [time(1200, 3)] },
  ]
  expect(timeHistory(runs)).toEqual([
    { metric: 'conteudo', page: '/carrinho', runs: [{ startedAt: 'a', ms: 1200, limit: 3 }, { startedAt: 'c', ms: 2400, limit: 2 }] },
    { metric: 'servidor', page: '/carrinho', runs: [{ startedAt: 'c', ms: 80, limit: 2 }] },
  ])
})

it('confere o limite e escreve o passo', () => {
  const open: Step = { action: 'abrir', url: 'https://loja.test/' }
  for (const limit of [0, -1, NaN, 61]) expect(() => checkSteps([open, { action: 'ver-tempo', metric: 'conteudo', limit }])).toThrow('Passo 2: o limite de tempo')
  expect(describeStep({ action: 'ver-tempo', metric: 'conteudo', limit: 2.5 })).toContain('o conteúdo principal aparece em até 2,5 s')
})
