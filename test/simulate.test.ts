import { expect, it } from 'vitest'
import { toStep } from '../src/main/agents/protocol'
import { Driver } from '../src/main/driver'
import { Recorder } from '../src/main/recorder'
import { checkSteps } from '../src/shared/editing'
import { checkSimulation, emptied, ruleFor, simulatedHeaders, type Simulation } from '../src/shared/simulate'
import { gherkinLines, toPlaywright, type Step } from '../src/shared/steps'

const error: Simulation = { method: 'GET', url: '/api/pedidos', effect: 'resposta', status: 500 }

it('a regra mais nova vale, e o método e o endereço precisam combinar', () => {
  const slow: Simulation = { method: '', url: '/api', effect: 'lenta', seconds: 2 }
  expect(ruleFor([slow, error], 'get', 'https://a.test/api/pedidos?x=1')).toBe(error)
  expect(ruleFor([slow, error], 'POST', 'https://a.test/api/pedidos')).toBe(slow)
  expect(ruleFor([error], 'GET', 'https://a.test/api/clientes')).toBeUndefined()
})

it('recusa uma simulação sem sentido e tira o que o efeito não usa', () => {
  expect(checkSimulation({ ...error, effect: 'sem-conexao', body: 'x', seconds: 3 })).toEqual({ method: 'GET', url: '/api/pedidos', effect: 'sem-conexao' })
  for (const [patch, reason] of [
    [{ url: ' ' }, 'endereço'],
    [{ method: 'VOAR' }, 'método'],
    [{ status: 302 }, 'status'],
    [{ effect: 'lenta', seconds: 31 }, 'demora'],
    [{ effect: 'outro' }, 'escolha'],
  ] as const)
    expect(() => checkSimulation({ ...error, ...patch } as Simulation)).toThrow(reason)
})

it('a resposta simulada diz o tipo certo e é aceita por uma página de outro servidor', () => {
  expect(simulatedHeaders('{"a":1}', 'https://a.test')).toMatchObject({ 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': 'https://a.test' })
  expect(simulatedHeaders('oi', undefined)['Content-Type']).toContain('text/plain')
  expect(emptied('{"itens":[1],"total":3,"a":{"b":[2]}}')).toBe('{"itens":[],"total":3,"a":{"b":[]}}')
  expect(emptied('<html>')).toBe('[]')
})

it('o teste acumula as simulações e volta às respostas reais', async () => {
  const seen: Simulation[][] = []
  const driver = new Driver({ simulate: async (rules: Simulation[]) => void seen.push(rules) } as never)
  const { signal } = new AbortController()
  await driver.runAll([{ action: 'simular', ...error }], signal)
  await driver.runAll([{ action: 'simular', method: '', url: '/api/x', effect: 'sem-conexao' }], signal)
  await driver.runAll([{ action: 'parar-simulacao' }], signal)
  expect(seen.map((rules) => rules.length)).toEqual([1, 2, 0])
})

it('aparece em Gherkin e no código, e pode vir antes de abrir a página', () => {
  const steps: Step[] = [
    { action: 'simular', ...error, body: '{"erro":"x"}' },
    { action: 'abrir', url: 'https://a.test' },
    { action: 'ver-texto', value: 'Tente de novo' },
    { action: 'parar-simulacao' },
  ]
  expect(checkSteps(steps)).toEqual(steps)
  expect(gherkinLines(steps)[0]).toContain('simulo a resposta 500 em GET "/api/pedidos"')
  const code = toPlaywright({ feature: 'F', name: 'N', steps, viewport: null })
  expect(code).toContain('route.fulfill({ status: 500')
  expect(code).toContain('page.unrouteAll')
  expect(() => checkSteps([steps[0]!, steps[2]!])).toThrow('primeiro passo')
})

it('a IA simula respostas, e uma simulação inválida volta com o motivo', () => {
  expect(toStep({ acao: 'simular', url: '/api/x', efeito: 'resposta', status: 500, corpo: { erro: 'x' }, metodo: null }, [])).toEqual({
    action: 'simular', method: '', url: '/api/x', effect: 'resposta', status: 500, body: '{"erro":"x"}',
  })
  expect(() => toStep({ acao: 'simular', url: '/api/x', efeito: 'lenta', segundos: 90 }, [])).toThrow('a demora vai de 1 a 30 segundos')
})

it('uma gravação começa com as simulações que a pessoa ligou', async () => {
  const browser = { url: 'https://a.test/', viewport: { width: 1, height: 1 }, simulations: [error], startCapture: async () => {}, stopCapture: async () => {}, setInspecting: async () => {} }
  const recorder = new Recorder(browser as never, () => () => {}, () => ({}) as never, () => {})
  await recorder.start()
  expect(recorder['steps'].map(({ action }: Step) => action)).toEqual(['simular', 'abrir'])
})
