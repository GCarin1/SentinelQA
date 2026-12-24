import { randomUUID } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import { coverageOf } from '../src/shared/coverage'
import { checkCells, checkExamples } from '../src/shared/data'
import { checkSteps } from '../src/shared/editing'
import { requestToTest } from '../src/shared/network'
import { testReport } from '../src/shared/report'
import type { Step } from '../src/shared/steps'

const store = () => new Store(mkdtempSync(join(tmpdir(), 'regressao-')))
let a: Store
let b: Store
beforeEach(() => {
  a = store()
  b = store()
})
afterEach(() => {
  a.close()
  b.close()
})
const key = randomUUID().replaceAll('-', '')
const t = (label: string, ...selectors: string[]) => ({ label, selectors })

it('relatório não leva token do endereço nem senha do corpo de API', () => {
  a.addTest({ feature: 'Loja', name: 'Chama API', viewport: null, steps: [
    { action: 'abrir', url: `http://loja.test/?token=${key}` },
    { action: 'requisicao', method: 'POST', url: '/api', status: 200, body: JSON.stringify({ usuario: 'ana', senha: key }), headers: { Authorization: `Bearer ${key}` } },
  ] })
  const [test] = a.tests()
  const files = Object.entries(unzipSync(exportProfile(a))).filter(([, c]) => strFromU8(c).includes(key)).map(([n]) => n)
  expect({ perfil: files, relatorioComMascara: testReport([test!], true).includes(key), relatorioSemMascara: testReport([test!], false).includes(key) }).toEqual({ perfil: [], relatorioComMascara: false, relatorioSemMascara: false })
})

it('renomear o documento mantém a cobertura', () => {
  a.saveKnowledge({ id: null, title: 'Regras', content: '- O cupom deve expirar em 30 dias' })
  a.addTest({ feature: 'Loja', name: 'Cupom', viewport: null, steps: [{ action: 'abrir', url: 'http://loja.test/' }], covers: [{ doc: 'Regras', rule: 'O cupom deve expirar em 30 dias' }] })
  const state = () => coverageOf(a.knowledge(), a.tests()).map(({ title, rules, lost }) => ({ title, ligados: rules.map((r) => r.tests.length), perdidos: lost.length }))
  expect(state()).toEqual([{ title: 'Regras', ligados: [1], perdidos: 0 }])
  const [doc] = a.knowledge()
  a.saveKnowledge({ id: doc!.id, title: 'Regras de cupom', content: doc!.content })
  expect(state()).toEqual([{ title: 'Regras de cupom', ligados: [1], perdidos: 0 }])
  // Outro documento com o título antigo continua dono da ligação.
  a.saveKnowledge({ id: null, title: 'Regras de cupom', content: '- O cupom deve expirar em 30 dias' })
  a.saveKnowledge({ id: doc!.id, title: 'Outras regras', content: doc!.content })
  expect(state().find(({ title }) => title === 'Regras de cupom')).toMatchObject({ ligados: [1] })
})

it('teste criado de requisição com cabeçalho vazio continua editável', () => {
  const made = requestToTest({ id: 1, method: 'POST', url: 'http://loja.test/api', status: 200, type: 'fetch', error: null, durationMs: 1, requestHeaders: { 'x-loja': '', 'content-type': 'application/json' }, requestBody: '{"a":1}', responseHeaders: {}, responseBody: '{}', startedAt: '2026-12-22T12:00:00.000Z' } as never, 1e6)
  expect(() => checkSteps([{ action: 'abrir', url: 'http://loja.test/' }, ...made.steps])).not.toThrow()
})

it('perfil com senha composta por exemplo pode ser importado de volta', () => {
  const steps: Step[] = [{ action: 'abrir', url: 'http://loja.test/' }, { action: 'preencher', target: t('Senha', '#s'), value: 'Loja-<sufixo>', secret: true }]
  checkSteps(steps); checkCells(checkExamples({ columns: ['sufixo'], rows: [['1'], ['2']] }, steps), steps)
  a.addTest({ feature: 'Acesso', name: 'Entra', viewport: null, steps, examples: { columns: ['sufixo'], rows: [['1'], ['2']] } })
  a.addTest({ feature: 'Loja', name: 'Outro teste sem relação', viewport: null, steps: [steps[0]!] })
  expect(importProfile(b, exportProfile(a)).summary.tests).toBe(2)
  const entry = b.tests().find(({ name }) => name === 'Entra')!
  expect(entry.steps[1]).toMatchObject({ value: '<sufixo>', secret: true })
  expect(entry.examples!.rows).toEqual([[''], ['']])
})

it('importar em outro computador mantém a ordem da lista de testes', () => {
  for (const name of ['Um', 'Dois', 'Três']) a.addTest({ feature: 'F', name, viewport: null, steps: [{ action: 'abrir', url: 'http://loja.test/' }] })
  importProfile(b, exportProfile(a))
  expect(b.tests().map((x) => x.name)).toEqual(a.tests().map((x) => x.name))
})

it('fluxo com chamada de API (cabeçalho e corpo) não duplica ao importar no mesmo computador', () => {
  const steps = checkSteps([{ action: 'abrir', url: 'http://loja.test/' }, { action: 'requisicao', method: 'POST', url: 'http://loja.test/api', status: 200, headers: { 'X-Loja': '7' }, body: '{"a":1}' }]) as never
  a.addMethod({ name: 'Prepara pedido', params: [], steps })
  a.addTest({ feature: 'F', name: 'Usa', viewport: null, steps: [{ action: 'usar', method: 'Prepara pedido', values: {} }] })
  const { summary } = importProfile(a, exportProfile(a))
  expect({ testes: summary.tests, fluxos: a.methods().map((m) => m.name) }).toEqual({ testes: 0, fluxos: ['Prepara pedido'] })
})
