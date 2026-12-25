import { expect, it } from 'vitest'
import { checkSteps } from '../src/shared/editing'
import type { Step } from '../src/shared/steps'

const open: Step = { action: 'abrir', url: ' https://app.test/ ' }
const CARD = { label: 'Cartão', selectors: ['#cartao'] }
const request = (patch: object): Step => ({ action: 'requisicao', method: 'GET', url: '/api', status: 200, ...patch }) as Step

it('devolve os passos prontos, sem campos opcionais vazios', () => {
  const target = { label: 'E-mail', selectors: ['#email'] }
  expect(checkSteps([open, { action: 'preencher', target, value: '' }, request({ body: ' ', contains: 'ok' })])).toEqual([
    { action: 'abrir', url: 'https://app.test/' },
    { action: 'preencher', target, value: '' },
    { action: 'requisicao', method: 'GET', url: '/api', status: 200, contains: 'ok' },
  ])
})

it('diz qual passo tem problema', () => {
  const cases: [Step[], string][] = [
    [[], 'O primeiro passo'],
    [[{ action: 'ver-texto', value: 'x' }, open], 'O primeiro passo'],
    [[open], 'ao menos um passo'],
    [[{ action: 'abrir', url: 'file:///c:/x' }, open], 'Passo 1: informe um endereço completo'],
    [[open, { action: 'arrastar', target: CARD }, { action: 'ver-texto', value: 'x' }], 'Passo 2: o passo seguinte precisa dizer onde soltar'],
    [[open, { action: 'soltar', target: CARD }], 'Passo 2: para soltar'],
    [[open, { action: 'ver-texto', value: '  ' }], 'Passo 2: informe o texto'],
    [[open, request({ url: '' })], 'Passo 2: informe o endereço'],
    [[open, request({ status: 0 })], 'Passo 2: o status'],
    [[open, request({ status: 200.5 })], 'Passo 2: o status'],
  ]
  for (const [steps, reason] of cases) expect(() => checkSteps(steps)).toThrow(reason)
})
