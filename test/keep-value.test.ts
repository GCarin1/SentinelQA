import { expect, it } from 'vitest'
import { toStep } from '../src/main/agents/protocol'
import { Driver } from '../src/main/driver'
import { resolveSteps, withoutSecrets } from '../src/shared/data'
import { checkLeaf } from '../src/shared/editing'
import { describeStep, methodsToPlaywright, toPlaywright, type LeafStep } from '../src/shared/steps'

const call = (patch: object): LeafStep => ({ action: 'requisicao', method: 'GET', url: 'https://loja.test/api/pedidos', status: 200, ...patch }) as LeafStep
const created = call({ save: [{ name: 'pedido', path: 'data.id' }] })
const run = (steps: LeafStep[], bodies: string[]) => {
  const sent: { url: string; body?: string; headers?: object }[] = []
  const port = { fetch: async (request: { url: string }) => ({ status: 200, body: (sent.push(request), bodies[sent.length - 1]!) }), hosts: new Set() }
  const driver = new Driver(port as never)
  return { sent, driver, done: driver.runAll(steps, new AbortController().signal) }
}

it('usa o valor guardado no endereço, no corpo e nas conferências dos passos seguintes', async () => {
  const steps = [created, call({ url: 'https://loja.test/api/pedidos/<pedido>', body: '{"id":<pedido>,"nota":"<pedido>"}', fields: [{ path: 'id', value: '<pedido>' }] })]
  const { sent, done, driver } = run(steps, ['{"data":{"id":42}}', '{"id":42}'])
  expect(await done).toMatchObject({ failedStep: null })
  expect(sent[1]).toMatchObject({ url: 'https://loja.test/api/pedidos/42', body: '{"id":42,"nota":"42"}' })
  driver.restart()
  expect(driver.fill(steps[1]!)).toEqual(steps[1])
})

it('para com o motivo quando a resposta não traz o valor', async () => {
  expect(await run([created], ['{"data":{}}']).done).toMatchObject({ failedStep: 0, message: 'A resposta não tem o campo data.id.' })
  expect(await run([created], ['{"data":{"id":""}}']).done).toMatchObject({ message: expect.stringContaining('veio vazio') })
})

it('um valor com nome de senha não aparece na mensagem de erro', async () => {
  const steps = [call({ save: [{ name: 'acesso', path: 'token' }] }), call({ headers: { Authorization: 'Bearer <acesso>' }, contains: '<acesso>' })]
  const { sent, done } = run(steps, ['{"token":"tk-abc-91"}', '{}'])
  const { message } = await done
  expect(sent[1]!.headers).toEqual({ Authorization: 'Bearer tk-abc-91' })
  expect(message).not.toContain('tk-abc-91')
  // O nome continua no teste que sai do aplicativo.
  expect(JSON.stringify(withoutSecrets({ steps }))).toContain('Bearer <acesso>')
})

it('confere o nome, o campo e o conflito com um dado', () => {
  expect(checkLeaf(call({ save: [{ name: ' pedido ', path: ' data.id ' }] }), 0)).toEqual(created)
  expect(checkLeaf(call({ save: [] }), 0)).toEqual(call({}))
  expect(() => checkLeaf(call({ save: [{ name: '', path: 'id' }] }), 1)).toThrow('Passo 2: dê um nome')
  expect(() => checkLeaf(call({ save: [{ name: 'a', path: '' }] }), 1)).toThrow('informe o campo da resposta que vira <a>')
  expect(() => checkLeaf(call({ save: [{ name: 'a', path: 'x' }, { name: 'a', path: 'y' }] }), 1)).toThrow('guarda dois valores')
  expect(() => resolveSteps({ steps: [created], examples: { columns: ['pedido'], rows: [['1']] } }, [], '')).toThrow('já é o nome de um dado')
})

it('aparece no Gherkin, no código do teste e no do fluxo', () => {
  expect(describeStep(created)).toContain('e guardo o campo data.id como "pedido"')
  const steps = [created, call({ url: 'https://loja.test/api/pedidos/<pedido>' })]
  const code = toPlaywright({ feature: 'F', name: 'N', viewport: null, steps })
  expect(code).toContain('import { guardar, guardado } from ')
  expect(code).toContain('guardar(page, "pedido", dados?.["data"]?.["id"])')
  expect(code).toContain('"https://loja.test/api/pedidos/" + guardado(page, "pedido")')
  expect(methodsToPlaywright([{ name: 'Abre', params: [], steps: [steps[1]!] }], [], ['pedido'])).toContain('guardado(page, "pedido")')
})

it('a IA também guarda e usa o valor', () => {
  expect(toStep({ acao: 'requisicao', metodo: 'GET', url: 'https://loja.test/api/pedidos', status: 200, guardar: { pedido: 'data.id' } }, [])).toEqual(created)
})
