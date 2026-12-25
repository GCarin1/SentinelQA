import { writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window.sentinel as any)[method as string](...(values as unknown[])), [name, args] as const)

/** Segue o contrato, menos o limite de 99 unidades, que ela esquece de conferir. */
const server = createServer((request, response) => {
  let text = ''
  request.on('data', (part) => (text += part)).on('end', () => {
    const answer = (status: number) => response.writeHead(status, { 'Content-Type': 'application/json' }).end('{}')
    if (request.headers.authorization !== 'Bearer chave-de-teste') return answer(401)
    if (request.method === 'GET') return answer(request.url === '/v1/pedidos/7' ? 200 : 404)
    const body = text ? JSON.parse(text) : {}
    answer(Number.isInteger(body.quantidade) && body.quantidade >= 1 ? 201 : 422)
  })
})
const file = join(sentinel.dir, 'loja.yaml')

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  writeFileSync(
    file,
    `openapi: 3.0.3
info: { title: Loja }
servers: [{ url: 'http://127.0.0.1:${(server.address() as AddressInfo).port}/v1' }]
security: [{ token: [] }]
components: { securitySchemes: { token: { type: http, scheme: bearer } } }
paths:
  /pedidos:
    post:
      summary: Cria um pedido
      requestBody: { required: true, content: { application/json: { schema: { type: object, required: [quantidade], properties: { quantidade: { type: integer, minimum: 1, maximum: 99 } } } } } }
      responses: { 201: { description: Criado }, 422: { description: Inválido }, 401: { description: Sem acesso } }
  /pedidos/{id}:
    parameters: [{ name: id, in: path, required: true, schema: { type: integer, example: 7 } }]
    get: { summary: Lê um pedido, responses: { 200: { description: Pedido }, 404: { description: Não existe } } }
    delete: { summary: Apaga um pedido, responses: { 204: { description: Apagado } } }
  /fotos:
    post: { requestBody: { content: { multipart/form-data: { schema: {} } } }, responses: { 200: { description: ok } } }
`,
  )
  await sentinel.launch()
  ui = sentinel.ui
  await sentinel.app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
  }, file)
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server.close()
}, 20_000)

const create = async () => {
  // Sem nenhum teste, o botão fica na própria tela.
  if (await ui.getByRole('button', { name: 'Criar teste' }).isVisible()) await ui.getByRole('button', { name: 'Criar teste' }).click()
  await ui.getByText('Do contrato de uma API').click()
  await ui.getByRole('dialog', { name: 'Testes da API Loja' }).waitFor()
  await ui.getByLabel('Credencial de token').fill('chave-de-teste')
}

it('cria os testes do contrato, sem marcar a exclusão nem o que não sabe montar', async () => {
  await ui.getByRole('button', { name: 'Testes', exact: true }).click()
  await create()
  expect(await ui.getByLabel('DELETE /pedidos/{id}').isChecked()).toBe(false)
  expect(await ui.getByLabel('POST /fotos').isDisabled()).toBe(true)
  expect(await ui.getByLabel('Credencial de token').getAttribute('type')).toBe('password')
  await sentinel.uiShot('contrato')
  await ui.getByRole('button', { name: /^Criar \d+ testes$/ }).click()
  await ui.getByText('12 testes criados na pasta API/Loja.').waitFor()
  await sentinel.uiShot('contrato-testes')
  // Repetir não duplica.
  await create()
  await ui.getByRole('button', { name: /^Criar \d+ testes$/ }).click()
  await ui.getByText('Nenhum teste novo na pasta API/Loja. 12 já existiam e ficaram como estavam.').waitFor()
}, 60_000)

it('os testes rodam sem abrir uma página e acham o limite que a API não confere', async () => {
  const tests = await api<any[]>('listTests')
  expect(tests).toHaveLength(12)
  for (const testBrowser of ['embutido', 'chrome']) {
    await api('setSettings', { testBrowser, testWindow: false })
    const failed: string[] = []
    for (const { id, name } of tests) {
      const { lastRun } = await api<any>('runTest', id)
      if (!lastRun.ok) failed.push(`${name}: ${lastRun.message}`)
    }
    expect(failed).toEqual(['quantidade acima do máximo, 100: A requisição retornou 201, e o esperado era 422.'])
  }
}, 120_000)

it('liga os testes às operações na Cobertura, e a credencial não aparece', async () => {
  const [test] = await api<any[]>('listTests')
  expect(test.covers[0].doc).toBe('API Loja')
  await ui.getByRole('button', { name: 'Cobertura', exact: true }).click()
  await ui.getByText('POST /pedidos: Cria um pedido').first().waitFor()
  await sentinel.uiShot('contrato-cobertura')
  expect(await ui.locator('body').innerText()).not.toContain('chave-de-teste')
}, 30_000)
