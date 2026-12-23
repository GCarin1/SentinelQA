import { expect, it } from 'vitest'
import type { TestCase } from '../src/shared/steps'
import { checkSuite, testsOfSuite, type Suite } from '../src/shared/suites'

const suite = (name: string, ...tags: string[]): Suite => ({ id: name, name, goal: 'fumaca', tags })
const test = (id: number, ...tags: string[]): TestCase => ({ id, feature: 'Loja', name: `Teste ${id}`, steps: [], tags, viewport: null, createdAt: '2026-12-23T00:00:00Z', lastRun: null })
const ids = (of: Suite, tests: TestCase[]) => testsOfSuite(of, tests).map(({ id }) => id)

it('reúne os testes que têm qualquer uma das etiquetas, na ordem recebida e sem repetir', () => {
  const tests = [test(3, 'rápido'), test(1, 'fumaça', 'rápido'), test(2, 'lento'), test(4), test(5, 'fumaça')]
  expect(ids(suite('Fumaça', 'fumaça', 'rápido'), tests)).toEqual([3, 1, 5])
})

it('compara etiquetas sem ligar para maiúsculas nem acentos', () => {
  const tests = [test(1, 'fumaça'), test(2, 'Regressão'), test(3, 'fumacinha')]
  expect(ids(suite('A', 'FUMACA', 'regressao'), tests)).toEqual([1, 2])
})

it('um teste sem etiquetas não entra, e uma suíte sem testes fica vazia', () => {
  const semEtiquetas: TestCase = { ...test(1), tags: undefined }
  expect(ids(suite('A', 'fumaça'), [semEtiquetas])).toEqual([])
  expect(ids(suite('A', 'fumaça'), [])).toEqual([])
})

it('apara o nome e as etiquetas e mantém o identificador e o objetivo', () => {
  const given: Suite = { id: 'abc', name: '  Regressão da loja  ', goal: 'regressao', tags: [' compra '] }
  expect(checkSuite(given, [])).toEqual({ id: 'abc', name: 'Regressão da loja', goal: 'regressao', tags: ['compra'] })
})

it('recusa suíte sem nome', () => {
  expect(() => checkSuite(suite('   ', 'compra'), [])).toThrow(/nome/)
})

it('recusa nome repetido, mesmo com outras maiúsculas e espaços', () => {
  const others = [suite('Regressão', 'compra')]
  expect(() => checkSuite(suite(' regressão ', 'pix'), others)).toThrow(/Já existe/)
  expect(checkSuite(suite('Reteste', 'pix'), others).name).toBe('Reteste')
})

it('recusa suíte sem etiqueta, inclusive com etiqueta em branco', () => {
  expect(() => checkSuite(suite('Vazia'), [])).toThrow(/etiqueta/)
  expect(() => checkSuite(suite('Em branco', '  '), [])).toThrow(/etiqueta/)
})
