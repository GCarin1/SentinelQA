import { existsSync, readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { DEFAULT_SETTINGS, type AgentState, type Settings } from '../src/shared/types'
import { TestApp } from './app'
import { bug, evidence } from './fixtures'

vi.setConfig({ testTimeout: 90_000 })

// O CLI falso cobra US$ 0,01 por resposta. O agente fica abrindo a loja até o pedido mandar terminar.
const sentinel = new TestApp(`
  const pedido = prompt.split('<pedido>')[1]
  if (!pedido) return { title: 'Texto pronto', description: 'Pela IA.', severity: 'media' }
  const url = /http:\\/\\/[\\d.:]+/.exec(pedido)[0]
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300)
  const agora = pedido.includes('TERMINE') || prompt.includes('Termine agora')
  return { mensagem: 'ok', acoes: agora ? [] : [{ acao: 'abrir', url }], bugs: [], concluido: agora }
`)
let server: Server
let origin = ''
let ui: TestApp['ui']

const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const settings = () => api<Settings>('getSettings')
/** Quantos pedidos a IA recebeu. */
const asked = () => (existsSync(join(sentinel.dir, 'pedidos.txt')) ? readFileSync(join(sentinel.dir, 'pedidos.txt'), 'utf8').split('\n=====\n').length - 1 : 0)
const notes = () => sentinel.app.evaluate(() => (globalThis as any).avisos as string[])
const button = (name: string) => ui.getByRole('button', { name, exact: true })
// O item do menu ganha um aviso ao lado do nome quando há um agente.
const go = (name: string) => (name === 'Agente' ? ui.locator('.sidebar .nav', { hasText: 'Agente' }).click() : button(name).first().click())
const toLimits = async () => {
  await go('Configurações')
  await ui.getByRole('navigation', { name: 'Seções das configurações' }).getByRole('button', { name: 'Modelos e gastos' }).click()
  await ui.getByRole('heading', { name: 'Limite de gasto' }).waitFor()
}
const perRun = () => ui.getByRole('textbox', { name: 'Por execução', exact: true })
const perMonth = () => ui.getByRole('textbox', { name: 'Por mês', exact: true })
const request = () => ui.getByLabel('Pedido ao agente')
const toForm = async () => {
  await go('Agente')
  if (!(await request().isVisible())) await button('Novo agente').click()
}
const pause = () => ui.getByRole('alert', { name: 'O agente espera você' })
const newest = async () => (await api<AgentState[]>('listAgents').catch(() => [] as AgentState[])).at(-1)
const wait = (ms = 1500) => ui.waitForTimeout(ms)

/** Começa um agente pela tela. */
async function start(goal = `Abra ${origin}`) {
  await toForm()
  await request().fill(goal)
  await button('Só executar').click()
  await button('Iniciar agente').click()
}
const stopAll = async () => {
  await go('Agente')
  for (const name of ['Interromper agente']) while (await button(name).count()) await button(name).first().click().then(() => wait(500))
}

beforeAll(async () => {
  server = createServer((_request, response) => response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<!doctype html><title>Loja</title><h1>Loja</h1>'))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const store = new Store(join(sentinel.dir, 'dados'))
  store.saveSettings({ models: { ...DEFAULT_SETTINGS.models, anthropic: '', openai: 'modelo-um' } })
  store.addBug({ evidence, images: [] }, bug)
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
  await sentinel.app.evaluate(({ BrowserWindow, Notification }) => {
    // Os avisos só saem com o aplicativo fora da frente.
    BrowserWindow.getAllWindows()[0]!.isFocused = () => false
    const list: string[] = ((globalThis as any).avisos = [])
    Notification.isSupported = () => true
    Notification.prototype.show = function () {
      list.push(`${this.title}: ${this.body}`)
    }
  })
}, 60_000)
beforeEach(async () => {
  sentinel.explainFailure()
})
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('os limites recusam zero, negativo, texto e número duvidoso, e o válido é salvo', async () => {
  await toLimits()
  for (const value of ['0', '-1', 'dez', '1.000']) {
    await perRun().fill(value)
    await button('Salvar limites').click()
    await ui.getByRole('alert').filter({ hasText: 'maior que zero' }).first().waitFor()
    expect((await settings()).spendLimits, value).toEqual({ run: null, month: null })
  }
  for (const spendLimits of [{ run: 0, month: null }, { run: null, month: -1 }, { run: 'um', month: null }])
    await expect(api('setSettings', { spendLimits })).rejects.toThrow('maior que zero')
  await expect(api('setSettings', { prices: { 'openai/x': { priceIn: -1, priceOut: 1 } } })).rejects.toThrow('preços')
  await perRun().fill('0,05')
  await perMonth().fill('US$ 100')
  await button('Salvar limites').click()
  await ui.getByText('Limites salvos.', { exact: false }).waitFor()
  await go('Bugs')
  await toLimits()
  expect([await perRun().inputValue(), await perMonth().inputValue()]).toEqual(['0,05', '100,00'])
  expect(sentinel.errors).toEqual([])
})

it('o preço fica no modelo, junto da conexão, e salvar o preço não muda os limites', async () => {
  const toPrice = async () => {
    await go('Configurações')
    await ui.getByRole('navigation', { name: 'Seções das configurações' }).getByRole('button', { name: 'Inteligência artificial' }).click()
  }
  await toPrice()
  const form = ui.locator('details.price-form')
  await form.locator('> summary').click()
  await form.getByRole('textbox', { name: 'Entrada, por milhão' }).fill('3')
  await form.getByRole('button', { name: 'Salvar preço' }).click()
  await form.getByRole('status').filter({ hasText: 'os dois preços' }).waitFor()
  await form.getByRole('textbox', { name: 'Saída, por milhão' }).fill('15')
  await form.getByRole('button', { name: 'Salvar preço' }).click()
  await form.getByText('Preço salvo.', { exact: false }).waitFor()
  expect(await settings()).toMatchObject({ prices: { 'openai/modelo-um': { priceIn: 3, priceOut: 15 } }, spendLimits: { run: 0.05, month: 100 } })
  await go('Bugs')
  await toPrice()
  expect(await ui.locator('details.price-form > summary').innerText()).toContain('US$ 3,00 e US$ 15,00')
  await toLimits()
  expect(await perMonth().inputValue()).toBe('100,00')
})

it('o pedido escrito continua ao ir às Configurações e voltar', async () => {
  await toForm()
  await request().fill('Pedido ainda não enviado')
  await toLimits()
  await go('Agente')
  expect(await request().inputValue()).toBe('Pedido ainda não enviado')
  await request().fill('')
})

it('avisa aos 80%, para aos 100% sem pedido a mais, e orientar não retoma', async () => {
  const before = asked()
  await start()
  // 4 respostas de US$ 0,01 em um limite de US$ 0,05 são 80%.
  const warning = ui.locator('.note.warn').getByRole('status')
  await warning.filter({ hasText: 'Esta execução já usou 80% do limite' }).waitFor({ timeout: 30_000 })
  expect(await warning.count()).toBe(1)
  await ui.getByText('Em US$ 0,05 o agente para', { exact: false }).waitFor()
  await pause().waitFor({ timeout: 30_000 })
  await pause().getByText('O agente parou: chegou ao limite de US$ 0,05 por execução').waitFor()
  await wait()
  expect(asked() - before).toBe(5)
  expect(await ui.locator('.note.warn').count()).toBe(0)
  expect(await pause().getByRole('radio', { checked: true }).count()).toBe(0)
  expect(await button('Escolha como seguir').isDisabled()).toBe(true)
  await ui.getByRole('textbox', { name: 'Orientação ao agente' }).fill('Continue, por favor')
  await button('Enviar orientação').click()
  await wait()
  expect(asked() - before).toBe(5)
  await go('Bugs')
  await go('Agente')
  await pause().waitFor()
  expect((await notes()).filter((note) => note.includes('limite'))).toHaveLength(1)

  await pause().getByRole('radio', { name: /Aumentar o limite e continuar/ }).check()
  const amount = pause().getByRole('textbox', { name: 'Novo limite por execução' })
  await amount.fill('0,05')
  await button('Aumentar e continuar').click()
  await pause().getByText('Escreva um valor maior que US$ 0,05', { exact: false }).waitFor()
  expect((await settings()).spendLimits.run).toBe(0.05)
  await amount.fill('0,08')
  await button('Aumentar e continuar').click()
  await pause().getByText('chegou ao limite de US$ 0,08', { exact: false }).waitFor({ timeout: 30_000 })
  expect([asked() - before, (await settings()).spendLimits.run]).toEqual([8, 0.08])

  await pause().getByRole('radio', { name: /Parar aqui/ }).check()
  await button('Parar o agente').click()
  await ui.locator('.entry.erro', { hasText: 'Parou no limite de gasto.' }).waitFor()
  await pause().waitFor({ state: 'hidden' })
  await wait()
  expect(asked() - before).toBe(8)
  expect(sentinel.errors).toEqual([])
})

it('mudar o limite em Configurações libera o agente parado, e só esta execução não muda o limite', async () => {
  await api('setSettings', { spendLimits: { run: 0.03, month: 100 } })
  const before = asked()
  await start()
  await pause().waitFor({ timeout: 30_000 })
  await toLimits()
  await perRun().fill('0,06')
  await button('Salvar limites').click()
  await go('Agente')
  await pause().getByText('chegou ao limite de US$ 0,06', { exact: false }).waitFor({ timeout: 30_000 })
  expect(asked() - before).toBe(6)
  await pause().getByRole('radio', { name: /Continuar só esta execução/ }).check()
  await button('Continuar esta execução').click()
  await vi.waitFor(() => expect(asked() - before).toBeGreaterThanOrEqual(9), { timeout: 30_000 })
  expect((await settings()).spendLimits.run).toBe(0.06)
  expect(await pause().count()).toBe(0)
  await stopAll()
  expect(sentinel.errors).toEqual([])
})

it('interromper um agente parado no teto tira o pedido de decisão da tela', async () => {
  await api('setSettings', { spendLimits: { run: 0.02, month: 100 } })
  await start()
  await pause().waitFor({ timeout: 30_000 })
  await button('Interromper agente').first().click()
  await vi.waitFor(async () => expect(await button('Interromper agente').count()).toBe(0))
  await wait(500)
  expect(await pause().count(), 'a pergunta continua na tela de um agente encerrado').toBe(0)
})

it('com o mês esgotado, recusa agente e texto de bug sem chamar a IA', async () => {
  await api('setSettings', { spendLimits: { run: null, month: 0.01 } })
  // A interface só relê o que foi mudado por fora depois de recarregar.
  await ui.reload()
  await ui.getByText('SentinelQA', { exact: true }).waitFor()
  const before = asked()
  await toForm()
  await request().fill(`Abra ${origin}`)
  await ui.getByRole('status').filter({ hasText: /Os US\$ 0,01 de \S+ acabaram/ }).waitFor()
  expect(await button('Iniciar agente').isDisabled()).toBe(true)
  const options = { goal: `Abra ${origin}`, context: '', docs: [], mode: 'tarefa', browser: 'embutido', viewport: null, displayId: null, showWindow: false, useLogin: false }
  await expect(api('startAgent', options)).rejects.toThrow('acabaram')
  await expect(api('askBug', 1, 'resuma')).rejects.toThrow('acabaram')
  expect(asked()).toBe(before)
  await request().fill('')
  await toLimits()
  await ui.getByText('No limite', { exact: true }).waitFor()
  await api('setSettings', { spendLimits: { run: null, month: null } })
  await api('askBug', 1, 'resuma')
  expect(asked()).toBe(before + 1)
})
