import { expect, it } from 'vitest'
import { toStep } from '../src/main/agents/protocol'
import { Driver } from '../src/main/driver'
import { withoutSecrets } from '../src/shared/data'
import { checkLeaf } from '../src/shared/editing'
import { asText, checkField, formatBody, pathParts } from '../src/shared/response'
import { describeStep, toPlaywright, type LeafStep } from '../src/shared/steps'

const step = (patch: object): LeafStep => ({ action: 'requisicao', method: 'GET', url: '/api/pedidos', status: 200, ...patch }) as LeafStep
const body = '{"pedido":{"itens":[{"nome":"Caneta","preco":2.5}],"pago":false,"cupom":null}}'
const run = (item: LeafStep, answer = { status: 200, body }) => {
  const sent: unknown[] = []
  const port = { fetch: async (request: unknown) => (sent.push(request), answer) }
  return { sent, done: new Driver(port as never).perform(item, new AbortController().signal) }
}

it('confere campos do JSON e diz o que veio no lugar', async () => {
  const fields = [{ path: 'pedido.itens[0].nome', value: 'Caneta' }, { path: 'pedido.pago', value: 'false' }, { path: '$.pedido.cupom', value: 'null' }]
  await run(step({ fields })).done
  await expect(run(step({ fields: [{ path: 'pedido.itens[0].preco', value: '3' }] })).done).rejects.toThrow('O campo pedido.itens[0].preco é "2.5", e o esperado era "3".')
  await expect(run(step({ fields: [{ path: 'pedido.itens[1].nome', value: 'x' }] })).done).rejects.toThrow('não tem o campo')
  await expect(run(step({ fields })).done).resolves.toBeUndefined()
  await expect(run(step({ fields }), { status: 200, body: '<html>' }).done).rejects.toThrow('não é um JSON')
  // Um nome herdado do JavaScript não é um campo da resposta.
  expect(checkField('{}', { path: 'constructor', value: '' })).toContain('não tem o campo')
  expect(pathParts('a..b')).toBeNull()
  expect(asText([1, { a: 2 }])).toBe('[1,{"a":2}]')
})

it('envia os cabeçalhos, e um segredo vazio é pedido antes de chamar a API', async () => {
  const { sent, done } = run(step({ headers: { 'X-Loja': '7' } }))
  await done
  expect(sent[0]).toMatchObject({ headers: { 'X-Loja': '7' } })
  const blank = run(step({ headers: { Authorization: 'Bearer ' } }))
  await expect(blank.done).rejects.toThrow('Falta o valor do cabeçalho Authorization')
  expect(blank.sent).toEqual([])
})

it('a credencial de um cabeçalho não aparece no texto, no código nem no que sai do aplicativo', () => {
  const item = step({ headers: { Authorization: 'Bearer abc.def', 'X-Loja': '7' } })
  const test = { feature: 'API', name: 'Pedidos', viewport: null, steps: [{ action: 'abrir' as const, url: 'https://a.test' }, item] }
  for (const text of [describeStep(item), toPlaywright(test), JSON.stringify(withoutSecrets(test, []))]) {
    expect(text).not.toContain('abc.def')
    expect(text).toContain('X-Loja')
  }
  expect(describeStep(step({ headers: { Authorization: 'Bearer <token>' }, fields: [{ path: 'a.b', value: '1' }] }))).toBe(
    'a requisição GET "/api/pedidos" com o cabeçalho "Authorization: Bearer <token>" retorna 200 e o campo a.b é "1"',
  )
})

it('recusa cabeçalho e campo inválidos com o número do passo', () => {
  expect(() => checkLeaf(step({ headers: { 'nome ruim': 'x' } }), 1)).toThrow('Passo 2: o cabeçalho nome ruim não é válido.')
  expect(() => checkLeaf(step({ headers: { 'X-A': 'a\nX-B: b' } }), 1)).toThrow('em uma linha')
  expect(() => checkLeaf(step({ fields: [{ path: 'a b', value: '' }] }), 1)).toThrow('não é um caminho válido')
})

it('a IA também envia cabeçalhos e confere campos', () => {
  expect(toStep({ acao: 'requisicao', metodo: 'GET', url: '/api/x', status: 200, cabecalhos: { 'X-Loja': 7 }, campos: { 'a.total': 10 } }, [])).toMatchObject({
    headers: { 'X-Loja': '7' },
    fields: [{ path: 'a.total', value: '10' }],
  })
  expect(() => toStep({ acao: 'requisicao', metodo: 'GET', url: '/api/x', status: 200, campos: { 'a b': 1 } }, [])).toThrow('A ação não vale')
})

it('formata o JSON e deixa outros textos como vieram', () => {
  expect(formatBody('{"a":1}')).toBe('{\n  "a": 1\n}')
  expect(formatBody('{"cortado":')).toBe('{"cortado":')
})
