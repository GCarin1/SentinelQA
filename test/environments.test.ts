import { expect, it } from 'vitest'
import { checkEnvironments, inEnvironment } from '../src/shared/environments'
import type { Step } from '../src/shared/steps'

const environments = checkEnvironments([
  { name: ' Homologação ', site: 'https://hml.loja.com/', api: 'https://api.hml.loja.com' },
  { name: 'Produção', site: 'https://loja.com', api: '' },
  { name: 'Local', site: 'http://localhost:3000', api: 'http://localhost:4000' },
])
const steps: Step[] = [
  { action: 'abrir', url: 'https://hml.loja.com/entrar?volta=/carrinho' },
  { action: 'requisicao', method: 'GET', url: 'https://api.hml.loja.com/saude', status: 200 },
  { action: 'requisicao', method: 'GET', url: '/interno', status: 200 },
  { action: 'abrir', url: 'https://pagamento.com/x' },
  { action: 'ver-url', value: 'hml.loja.com/painel' },
  { action: 'ver-url', value: 'https://hml.loja.com/painel' },
  { action: 'ver-url', value: 'outra-hml.loja.com' },
  { action: 'ver-texto', value: 'Visite hml.loja.com' },
]
const addresses = (name: string) => inEnvironment(steps, environments, name).map((step) => ('url' in step ? step.url : 'value' in step ? step.value : ''))

it('troca site e API pelos do ambiente escolhido e deixa o resto como está', () => {
  expect(addresses('Local')).toEqual([
    'http://localhost:3000/entrar?volta=/carrinho',
    'http://localhost:4000/saude',
    '/interno',
    'https://pagamento.com/x',
    'localhost:3000/painel',
    'http://localhost:3000/painel',
    'outra-hml.loja.com',
    'Visite hml.loja.com',
  ])
  // Sem API própria, vale o endereço do site.
  expect(addresses('Produção')[1]).toBe('https://loja.com/saude')
})

it('volta ao ponto de partida ao escolher o ambiente em que o teste foi gravado', () => {
  expect(inEnvironment(inEnvironment(steps, environments, 'Local'), environments, 'Homologação')).toEqual(steps)
  expect(inEnvironment(steps, environments, '')).toBe(steps)
})

it('não executa em outro lugar quando o ambiente deixou de existir', () => {
  expect(() => inEnvironment(steps, environments, 'Antigo')).toThrow('não existe mais')
})

it('recusa ambiente sem nome, repetido ou com endereço que não é só o servidor', () => {
  const base = { name: 'A', site: 'https://a.com', api: '' }
  const cases: [object[], string][] = [
    [[{ ...base, name: ' ' }], 'Dê um nome'],
    [[base, { ...base, name: 'a' }], 'Já existe'],
    [[{ ...base, site: 'a.com' }], 'Site de A: informe um endereço completo'],
    [[{ ...base, site: 'https://a.com/loja' }], 'sem caminho'],
    [[{ ...base, api: 'file:///c:/x' }], 'API de A'],
  ]
  for (const [list, reason] of cases) expect(() => checkEnvironments(list as typeof environments)).toThrow(reason)
})
