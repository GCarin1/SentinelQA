import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'
import { Store } from '../src/main/store'
import { addCovers, coverageOf, matchRules, rulesOf, suggestTests, withoutCover } from '../src/shared/coverage'
import type { KnowledgeDoc } from '../src/shared/knowledge'
import { toGherkin, type TestCase } from '../src/shared/steps'
import { inGroup, parseTags, tagsOf } from '../src/shared/tags'

const content = `# Pagamento
Este documento explica o pagamento.
- O valor mínimo é 10 reais
1. Só gerente aprova acima de 500
O cupom não pode ser usado duas vezes. Esta frase é só contexto.
RN-12 Boleto vence em 3 dias
Cenário: Cartão recusado mostra o motivo
`
const doc = (title: string, text = content) => ({ id: 1, title, content: text, updatedAt: '' }) as unknown as KnowledgeDoc
const test = (id: number, patch: Partial<TestCase> = {}): TestCase =>
  ({ id, feature: 'Pagamento', name: `Teste ${id}`, steps: [], viewport: null, createdAt: '', lastRun: null, ...patch }) as TestCase

it('tira do documento as regras, e não os títulos nem o texto de contexto', () => {
  expect(rulesOf(content)).toEqual([
    'O valor mínimo é 10 reais',
    'Só gerente aprova acima de 500',
    'O cupom não pode ser usado duas vezes.',
    'RN-12 Boleto vence em 3 dias',
    'Cartão recusado mostra o motivo',
  ])
  expect(rulesOf('GET /pedidos: lista\n- id (obrigatório)\nPOST /pedidos: cria')).toEqual(['GET /pedidos: lista', 'POST /pedidos: cria'])
})

it('a situação de uma regra vem dos testes ligados a ela', () => {
  const cover = (rule: string) => ({ covers: [{ doc: 'Regras', rule }] })
  const run = (ok: boolean) => ({ lastRun: { ok } as TestCase['lastRun'] })
  const [found] = coverageOf(
    [doc('Regras')],
    [
      test(1, { ...cover('O valor mínimo é 10 reais'), ...run(true) }),
      test(2, { ...cover('Só gerente aprova acima de 500'), ...run(true) }),
      test(3, { ...cover('só gerente  aprova acima de 500'), ...run(false) }),
      test(4, cover('RN-12 Boleto vence em 3 dias')),
      test(5, cover('Regra que saiu do documento')),
    ],
  )
  expect(found!.rules.map(({ state }) => state)).toEqual(['passou', 'falhou', 'sem-teste', 'nao-executado', 'sem-teste'])
  expect(found!.lost).toMatchObject([{ rule: 'Regra que saiu do documento', test: { id: 5 } }])
})

it('uma regra citada pela IA só vale se existir em um documento, e não se repete', () => {
  const cited = matchRules([doc('Regras')], ['o valor minimo é 10 reais.', 'Regra inventada', ''])
  expect(cited).toEqual([{ doc: 'Regras', rule: 'O valor mínimo é 10 reais' }])
  expect(addCovers(cited, [...cited, { doc: 'Outro', rule: 'x' }])).toHaveLength(2)
  expect(withoutCover(cited, cited[0]!)).toEqual([])
})

it('sugere os testes com as palavras da regra', () => {
  const tests = [test(1, { name: 'Gerente aprova pagamento alto' }), test(2, { name: 'Entra no sistema' })]
  expect(suggestTests('Só gerente aprova acima de 500', tests).map(({ id }) => id)).toEqual([1])
})

it('etiquetas são normalizadas, agrupam testes e saem no Gherkin', () => {
  expect(parseTags('@Fumaça, regressão;fumaça  a@b')).toEqual(['fumaça', 'regressão', 'ab'])
  const tagged = test(1, { tags: ['fumaça'] })
  expect(tagsOf([tagged, test(2)])).toEqual(['fumaça'])
  expect([inGroup(tagged, '@fumaça'), inGroup(test(2), '@fumaça'), inGroup(test(2), 'Pagamento'), inGroup(test(2), '')]).toEqual([true, false, true, true])
  expect(toGherkin(tagged)).toContain('  @fumaça\n  Cenário: Teste 1')
})

it('um banco de versão anterior ganha etiquetas e regras sem perder os testes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cobertura-'))
  const old = new Store(dir)
  old.addTest({ feature: 'F', name: 'N', steps: [{ action: 'abrir', url: 'https://a.test' }], viewport: null })
  const file = (old['db'] as unknown as { location(): string }).location()
  old.close()
  const db = new DatabaseSync(file)
  db.exec('ALTER TABLE tests DROP COLUMN tags; ALTER TABLE tests DROP COLUMN covers')
  db.close()
  const store = new Store(dir)
  expect(store.tests()).toMatchObject([{ name: 'N', tags: [], covers: [] }])
  store.updateTest(1, { tags: ['x'], covers: [{ doc: 'D', rule: 'r' }] })
  expect(store.tests()).toMatchObject([{ tags: ['x'], covers: [{ doc: 'D', rule: 'r' }] }])
  store.close()
})

it('uma rota citada no meio do texto é mais uma regra, e não apaga as outras', () => {
  expect(rulesOf('- O desconto é de no máximo 10%\nGET /pedidos devolve a lista\n- Pedido sem item não fecha')).toEqual(['O desconto é de no máximo 10%', 'GET /pedidos devolve a lista', 'Pedido sem item não fecha'])
})

it('regras que só diferem pelo sinal de comparação são diferentes', () => {
  const doc = { id: 1, title: 'Regras', content: '- O desconto deve ser < 10%\n- O desconto deve ser > 10%', updatedAt: '' } as KnowledgeDoc
  const test = { id: 1, name: 'T', feature: 'F', steps: [], covers: [{ doc: 'Regras', rule: 'O desconto deve ser < 10%' }], lastRun: null } as unknown as TestCase
  expect(coverageOf([doc], [test])[0]!.rules.map(({ state }) => state)).toEqual(['nao-executado', 'sem-teste'])
})
