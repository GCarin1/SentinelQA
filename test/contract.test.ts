import { expect, it } from 'vitest'
import { stringify } from 'yaml'
import { contractOf, contractTests, CASE_KINDS, type ContractChoice } from '../src/shared/contract'
import { checkSteps } from '../src/shared/editing'

const V3 = {
  openapi: '3.0.3',
  info: { title: 'Loja' },
  servers: [{ url: 'https://{casa}.loja.test/v1/', variables: { casa: { default: 'api' } } }],
  security: [{ token: [] }],
  components: {
    securitySchemes: { token: { type: 'http', scheme: 'bearer' }, chave: { type: 'apiKey', in: 'query', name: 'chave' }, biscoito: { type: 'apiKey', in: 'cookie', name: 'sid' } },
    schemas: {
      Pedido: {
        type: 'object',
        required: ['id', 'cliente', 'itens'],
        properties: {
          id: { type: 'string', format: 'uuid', readOnly: true },
          cliente: { type: 'string', minLength: 3, maxLength: 10 },
          estado: { type: 'string', enum: ['aberto', 'pago'] },
          itens: { type: 'array', minItems: 1, items: { type: 'object', required: ['quantidade'], properties: { quantidade: { type: 'integer', minimum: 1, maximum: 99 } } } },
        },
      },
    },
  },
  paths: {
    '/pedidos': {
      get: { summary: 'Lista os pedidos', security: [], parameters: [{ name: 'pagina', in: 'query', required: true, schema: { type: 'integer', minimum: 1 } }], responses: { 200: {} } },
      post: { summary: 'Cria um pedido', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Pedido' } } } }, responses: { 201: {}, 422: {}, 401: {} } },
    },
    '/pedidos/{id}': { delete: { security: [{ chave: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', example: 7 } }], responses: { 204: {}, 404: {} } } },
    '/fotos': { post: { requestBody: { content: { 'multipart/form-data': { schema: {} } } }, responses: { 200: {} } }, get: { security: [{ biscoito: [] }], responses: { 200: {} } } },
  },
}
const contract = contractOf(JSON.stringify(V3))!
const all: ContractChoice = { server: contract.server, access: { token: '<token>', chave: 'abc' }, paths: { id: '7' }, kinds: [...CASE_KINDS], operations: contract.operations.map((_, index) => index) }
const tests = contractTests(contract, all)
const of = (feature: string) =>
  Object.fromEntries(tests.filter((item) => item.feature === feature).map(({ name, steps: [step] }) => [name, step?.action === 'requisicao' ? { ...step, body: step.body && JSON.parse(step.body) } : null]))

it('lê o endereço, as credenciais e os valores de caminho, em JSON ou YAML', () => {
  expect(contract).toMatchObject({ title: 'Loja', server: 'https://api.loja.test/v1/', paths: { id: '7' } })
  expect(contract.access.map(({ name, place, key, prefix }) => [name, place, key, prefix])).toEqual([['token', 'header', 'Authorization', 'Bearer '], ['chave', 'query', 'chave', '']])
  expect(contractOf(stringify(V3, { aliasDuplicateObjects: false }))).toEqual(contract)
  expect(contractOf('# Regras do pedido')).toBeNull()
})

it('monta sucesso, campo ausente, limites e falta de autorização com o status do contrato', () => {
  const create = of('POST /pedidos')
  const body = { cliente: 'teste', itens: [{ quantidade: 1 }] }
  expect(create['com dados válidos']).toMatchObject({ method: 'POST', url: 'https://api.loja.test/v1/pedidos', status: 201, body, headers: { Authorization: 'Bearer <token>', 'Content-Type': 'application/json' } })
  expect(create['sem o corpo']).toMatchObject({ status: 422, body: undefined })
  expect(create['sem cliente']).toMatchObject({ status: 422, body: { itens: body.itens } })
  expect(create['sem itens[0].quantidade']).toMatchObject({ status: 422, body: { cliente: 'teste', itens: [{}] } })
  expect(create['itens[0].quantidade no máximo, 99']).toMatchObject({ status: 201, body: { itens: [{ quantidade: 99 }] } })
  expect(create['itens[0].quantidade acima do máximo, 100']).toMatchObject({ status: 422, body: { itens: [{ quantidade: 100 }] } })
  expect(create['itens[0].quantidade abaixo do mínimo, 0']).toMatchObject({ status: 422 })
  expect(create['cliente com 11 caracteres, acima do máximo']!.body.cliente).toHaveLength(11)
  expect(create['itens sem nenhum item']).toMatchObject({ status: 422, body: { itens: [] } })
  expect(create['estado com um valor fora da lista']).toMatchObject({ status: 422, body: { estado: 'valor-invalido' } })
  expect(create['sem a credencial']).toMatchObject({ status: 401 })
  expect(create['sem a credencial']!.headers).not.toHaveProperty('Authorization')
  // O servidor preenche o id, então ninguém o envia nem testa a falta dele.
  expect(Object.keys(create).some((name) => /\bid\b/.test(name))).toBe(false)
})

it('usa os parâmetros da consulta e do caminho, e avisa quando o status é suposto', () => {
  const list = of('GET /pedidos')
  expect(list['com dados válidos']).toMatchObject({ url: 'https://api.loja.test/v1/pedidos?pagina=1', status: 200 })
  expect(list['sem pagina']).toMatchObject({ url: 'https://api.loja.test/v1/pedidos', status: 400 })
  expect(list['pagina com texto no lugar do número']!.url).toContain('?pagina=texto')
  expect(list).not.toHaveProperty('sem a credencial')
  expect(contract.operations[0]!.cases.filter(({ guessed }) => guessed).map(({ name }) => name)).toContain('sem pagina')
  const remove = of('DELETE /pedidos/{id}')
  expect(remove['com dados válidos']).toMatchObject({ url: 'https://api.loja.test/v1/pedidos/7?chave=abc', status: 204 })
  expect(remove['com id que não existe']).toMatchObject({ url: 'https://api.loja.test/v1/pedidos/999999999?chave=abc', status: 404 })
  expect(remove['sem a credencial']).toMatchObject({ url: 'https://api.loja.test/v1/pedidos/7', status: 401 })
})

it('explica o que não consegue montar, e pede o que falta', () => {
  expect(contract.operations.filter(({ problem }) => problem).map(({ method, path, problem }) => `${method} ${path}: ${problem}`)).toEqual(['GET /fotos: a forma de autenticação não é aceita', 'POST /fotos: o corpo não é JSON'])
  expect(() => contractTests(contract, { ...all, server: '/v1' })).toThrow('Informe o endereço da API')
  expect(() => contractTests(contract, { ...all, access: {} })).toThrow('Informe a credencial de token')
  expect(() => contractTests(contract, { ...all, paths: { id: ' ' } })).toThrow('Informe o valor de id')
})

it('lê um Swagger 2, e um contrato que cita a si mesmo tem fim', () => {
  const old = contractOf(`swagger: '2.0'
info: { title: Contas }
host: api.contas.test
basePath: /v1
securityDefinitions: { acesso: { type: basic } }
security: [{ acesso: [] }]
definitions: { Conta: { type: object, required: [saldo, mae], properties: { saldo: { type: number, minimum: 0, exclusiveMinimum: true }, mae: { $ref: '#/definitions/Conta' } } } }
paths:
  /contas:
    put:
      parameters: [{ name: corpo, in: body, required: true, schema: { $ref: '#/definitions/Conta' } }]
      responses: { 200: { description: Salva } }
`)!
  expect(old.server).toBe('https://api.contas.test/v1')
  expect(old.access[0]).toMatchObject({ prefix: 'Basic ' })
  expect(old.operations[0]!.cases.find(({ name }) => name === 'saldo no mínimo, 0.01')).toMatchObject({ status: 200 })
  expect(old.operations[0]!.cases.length).toBeLessThan(40)
})

it('um teste só de API é aceito sem abrir uma página, desde que o endereço seja completo', () => {
  for (const { steps } of tests) expect(checkSteps(steps)).toHaveLength(1)
  expect(() => checkSteps([{ action: 'requisicao', method: 'GET', url: '/pedidos', status: 200 }])).toThrow('Passo 1: sem abrir uma página antes')
})
