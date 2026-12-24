import { expect, it } from 'vitest'
import { stringify } from 'yaml'
import { pick } from '../src/shared/budget'
import { knowledgeItems } from '../src/shared/knowledge'
import { summarizeOpenApi } from '../src/shared/openapi'

const V3 = {
  openapi: '3.0.3',
  info: { title: 'Loja', version: '1.2', description: 'Pedidos da loja.' },
  servers: [{ url: 'https://api.loja.test' }],
  security: [{ token: [] }],
  components: {
    securitySchemes: { token: { type: 'http', scheme: 'bearer' } },
    parameters: { Pagina: { name: 'pagina', in: 'query', schema: { type: 'integer', minimum: 1 } } },
    responses: { Invalido: { description: 'Dados inválidos', content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' } } } } },
    schemas: {
      Erro: { type: 'object', properties: { mensagem: { type: 'string' } } },
      Base: { type: 'object', required: ['id'], properties: { id: { type: 'string', format: 'uuid' } } },
      Pedido: {
        allOf: [
          { $ref: '#/components/schemas/Base' },
          {
            type: 'object',
            required: ['itens'],
            properties: {
              itens: { type: 'array', minItems: 1, items: { type: 'object', required: ['quantidade'], properties: { quantidade: { type: 'integer', minimum: 1, maximum: 99, description: 'Unidades do produto' } } } },
              estado: { type: 'string', enum: ['aberto', 'pago'] },
              cupom: { type: 'string', maxLength: 10, nullable: true },
              origem: { $ref: '#/components/schemas/Pedido' },
            },
          },
        ],
      },
    },
  },
  paths: {
    '/pedidos': {
      parameters: [{ $ref: '#/components/parameters/Pagina' }],
      get: { summary: 'Lista os pedidos', security: [], responses: { 200: { description: 'OK', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Base' } } } } } } },
      post: {
        summary: 'Cria um pedido',
        description: 'Só o gerente cria pedidos acima de R$ 1.000.',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Pedido' } } } },
        responses: { 201: { description: 'Criado' }, 422: { $ref: '#/components/responses/Invalido' } },
      },
    },
  },
}

it('resume um OpenAPI 3 com limites, obrigatoriedade e respostas', () => {
  const { title, content } = summarizeOpenApi(JSON.stringify(V3))!
  expect(title).toBe('API Loja')
  expect(content).toContain('API Loja, versão 1.2\nPedidos da loja.\nServidores: https://api.loja.test\nAutenticação token: http, bearer')
  const [, list, create] = content.split('\n\n')
  expect(list).toBe(
    [
      'GET /pedidos: Lista os pedidos',
      'Autenticação: nenhuma',
      '- parâmetro pagina (query): inteiro (mínimo 1)',
      'Resposta 200 (OK): lista de objeto',
      '  - id (obrigatório): texto (formato uuid)',
    ].join('\n'),
  )
  for (const text of [
    'POST /pedidos: Cria um pedido',
    'Só o gerente cria pedidos acima de R$ 1.000.',
    'Autenticação: token',
    'Corpo obrigatório (application/json): objeto',
    '  - id (obrigatório): texto (formato uuid)',
    '  - itens (obrigatório): lista de objeto (mínimo 1 itens)',
    '    - quantidade (obrigatório): inteiro (de 1 a 99). Unidades do produto',
    '  - estado: texto (valores aberto, pago)',
    '  - cupom: texto (máximo 10 caracteres; aceita nulo)',
    'Resposta 201 (Criado)',
    'Resposta 422 (Dados inválidos): objeto\n  - mensagem: texto',
  ]) expect(create).toContain(text)
})

it('YAML e JSON dão o mesmo resumo', () => {
  expect(summarizeOpenApi(stringify(V3, { aliasDuplicateObjects: false }))).toEqual(summarizeOpenApi(JSON.stringify(V3)))
})

it('resume um Swagger 2', () => {
  const { content } = summarizeOpenApi(`swagger: '2.0'
info: { title: Contas }
host: api.contas.test
basePath: /v1
securityDefinitions: { chave: { type: apiKey, in: header, name: X-Chave } }
definitions: { Conta: { type: object, required: [saldo], properties: { saldo: { type: number } } } }
paths:
  /contas/{id}:
    put:
      parameters:
        - { name: id, in: path, required: true, type: string, maxLength: 8 }
        - { name: corpo, in: body, schema: { $ref: '#/definitions/Conta' } }
      responses: { 200: { description: Salva, schema: { $ref: '#/definitions/Conta' } } }
`)!
  expect(content).toContain('Servidores: https://api.contas.test/v1\nAutenticação chave: apiKey, header X-Chave')
  expect(content).toContain('- parâmetro id (path, obrigatório): texto (máximo 8 caracteres)\nCorpo: objeto\n  - saldo (obrigatório): número\nResposta 200 (Salva): objeto')
})

it('qualquer outro texto fica como está', () => {
  for (const text of ['# Regras\nopenapi: mencionado no texto', '{"openapi": "3.0.0"', '{"openapi":"3.0.0"}', 'a: [', '{"nome":"x"}']) {
    expect(summarizeOpenApi(text)).toBeNull()
  }
})

it('de um contrato grande, a IA recebe a operação do pedido', () => {
  const paths = Object.fromEntries(
    Array.from({ length: 400 }, (_, index) => [`/recurso${index}`, { get: { summary: `Consulta genérica ${index}`, description: 'texto '.repeat(40), responses: {} } }]),
  )
  const { title, content } = summarizeOpenApi(JSON.stringify({ ...V3, paths: { ...paths, ...V3.paths } }))!
  expect(content.length).toBeGreaterThan(80_000)
  expect(pick(knowledgeItems([{ id: 1, title, content }]), 'Teste a API que cria pedidos', 12_000).text).toContain('POST /pedidos: Cria um pedido')
})

it('um contrato que cita a si mesmo não multiplica o resumo', () => {
  const self = { $ref: '#/components/schemas/Item' }
  const properties = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`parente${index}`, index % 3 ? self : index % 2 ? { type: 'array', items: self } : { allOf: [self] }]))
  const text = JSON.stringify({ openapi: '3.0.3', info: { title: 'Itens' }, paths: { '/itens': { get: { responses: { 200: { description: 'ok', content: { 'application/json': { schema: self } } } } } } }, components: { schemas: { Item: { type: 'object', properties: { nome: { type: 'string' }, ...properties } } } } })
  const { content } = summarizeOpenApi(text)!
  expect(content).toContain('- nome: texto')
  expect(content).toContain('- parente11')
  expect(content.length).toBeLessThan(2_000)
})
