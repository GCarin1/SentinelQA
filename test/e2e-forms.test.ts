import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'

const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
let origin = ''
const held: ServerResponse[] = []
const server = createServer((request, response) => {
  if (request.url === '/lento') return void held.push(response)
  response.setHeader('content-type', 'text/html; charset=utf-8').end('<h1>Loja</h1>')
})
const api = <T>(name: string, ...args: unknown[]): Promise<T> =>
  ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const dialog = () => ui.locator('dialog[open]')
const part = (name: string) => ui.locator('.register-head').getByRole('button', { name: new RegExp(`^${name}`) })
const make = (name: string, value: string, path = '/') =>
  api<{ id: number }>('saveTest', {
    id: null, feature: 'Loja', name, folder: '', tags: [], covers: [], examples: null,
    steps: [{ action: 'abrir', url: origin + path }, { action: 'ver-texto', value }],
  })

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
}, 40_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close().catch(() => {})
  server.closeAllConnections()
  server.close()
}, 20_000)

it('interromper para na hora, mesmo com uma página que não responde', async () => {
  await api('setSettings', { testWatch: false })
  await make('Lento', 'Loja', '/lento')
  await button('Testes').click()
  await button('Executar todos').click()
  await vi.waitFor(() => expect(held).toHaveLength(1), 15_000)
  const started = Date.now()
  await button('Interromper todos').click()
  await ui.locator('.batch').waitFor({ state: 'detached', timeout: 10_000 })
  expect(Date.now() - started).toBeLessThan(5_000)
}, 40_000)

it('o resultado do grupo sai quando outra execução começa fora da página', async () => {
  const { id } = await make('Falha', 'Nada disso')
  void api('runTests', [id]).catch(() => {})
  await ui.locator('.batch').waitFor()
  await ui.locator('.batch').waitFor({ state: 'detached', timeout: 25_000 })
  await ui.getByLabel('Buscar testes').fill('Falha')
  await button('Executar 1 teste').click()
  const summary = ui.getByRole('status', { name: 'Resultado da execução em grupo' })
  await summary.getByText('1 de 1 falhou: Falha.').waitFor({ timeout: 25_000 })
  const { id: good } = await make('Passa', 'Loja')
  await api('runTests', [good])
  await vi.waitFor(async () => expect(await summary.count()).toBe(0))
}, 60_000)

it('um formulário com mudanças pergunta antes de se perder', async () => {
  await part('Dados').click()
  await button('Criar dado').click()
  await ui.getByLabel('Nome do dado').fill('CUPOM')
  await button('Bugs').click()
  await dialog().getByText('Sair sem salvar o dado?').waitFor()
  await dialog().getByRole('button', { name: 'Cancelar' }).click()
  await ui.getByLabel('Valor', { exact: true }).fill('ABC123')
  await ui.getByLabel('É senha ou dado pessoal').check()
  await button('Salvar dado').click()
  await button('Editar CUPOM').click()
  // Sem mudança, nada pergunta.
  await part('Suítes').click()
  await button('Criar suíte').click()
  await ui.getByLabel('Nome da suíte').fill('Fumaça')
  await button('Bugs').click()
  await dialog().getByText('Sair sem salvar a suíte?').waitFor()
  await dialog().getByRole('button', { name: 'Sair sem salvar' }).click()
}, 40_000)

it('um nome novo que não foi salvo também pergunta antes de se perder', async () => {
  const { id } = await make('Renomear isto', 'Loja')
  await button('Testes').click()
  await part('Testes').click()
  await ui.getByLabel('Buscar testes').fill('Renomear isto')
  await ui.getByRole('button', { name: /Renomear isto/ }).first().click()
  await button('Mais').click()
  await ui.getByRole('menuitem', { name: 'Renomear' }).click()
  await ui.getByLabel('Cenário', { exact: true }).fill('Outro nome')
  await button('Bugs').click()
  await dialog().getByText('Sair sem salvar o novo nome?').waitFor()
  await dialog().getByRole('button', { name: 'Sair sem salvar' }).click()
  expect((await api<{ id: number; name: string }[]>('listTests')).find((test) => test.id === id)!.name).toBe('Renomear isto')
}, 40_000)

it('deixar de ser senha pede o valor de novo, em vez de apagá-lo', async () => {
  const saved = async () => (await api<{ data: { name: string; value: string; secret: boolean }[] }>('getSettings')).data[0]
  await button('Testes').click()
  await part('Dados').click()
  await button('Editar CUPOM').click()
  await ui.getByLabel('É senha ou dado pessoal').uncheck()
  await button('Salvar dado').click()
  expect(await saved()).toMatchObject({ value: 'ABC123', secret: true })
  await ui.getByPlaceholder('Digite o valor de novo').fill('XYZ')
  await button('Salvar dado').click()
  await vi.waitFor(async () => expect(await saved()).toMatchObject({ value: 'XYZ', secret: false }))
  expect(sentinel.errors).toEqual([])
}, 40_000)
