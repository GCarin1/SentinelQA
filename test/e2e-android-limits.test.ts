import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { TestApp } from './app'
import { FakeAndroid } from './fake-android'

/** Toca no botão proibido, digita ao lado dele, usa Enter e desiste. */
const sentinel = new TestApp(String.raw`
const past = prompt.split('<historico>')[1].split('</historico>')[0]
const did = (text) => past.includes(text)
const ref = (name) => Number((prompt.match(new RegExp('\\[(\\d+)\\] [^"\\n]*"' + name)) || [])[1])
const say = (mensagem, acoes, more) => ({ mensagem, acoes, bugs: [], teste: null, concluido: false, ...more })
if (!did('Feito: abro')) return say('Abro a loja.', [{ acao: 'abrir-app' }])
if (!did('toco em "Ver carrinho"')) return say('Vou ao carrinho.', [{ acao: 'tocar', ref: ref('Ver carrinho') }])
if (!did('Aplicar está nos limites')) return say('Aplico.', [{ acao: 'preencher', ref: ref('Cupom'), valor: 'QA10' }, { acao: 'tocar', ref: ref('Aplicar cupom') }])
if (!did('Feito: aperto') && (past.match(/Aplicar está nos limites/g) || []).length < 2) return say('Uso a tecla.', [{ acao: 'tecla', valor: 'Enter' }])
return say('Não consegui.', [], { concluido: true })`)
const phone = new FakeAndroid()

beforeAll(async () => {
  await phone.start()
  phone.plug()
  process.env['SENTINELQA_ADB'] = phone.adb
  await sentinel.launch()
}, 60_000)
afterAll(async () => {
  delete process.env['SENTINELQA_ADB']
  await sentinel.app?.close()
  phone.stop()
}, 20_000)

it('no aplicativo, o botão proibido não recebe toque nem Enter do campo ao lado', async () => {
  sentinel.explainFailure()
  const { ui } = sentinel
  const button = (name: string) => ui.getByRole('button', { name, exact: true })
  await ui.evaluate(() => (window as any).sentinel.setSettings({ agentLimits: { words: ['Aplicar'], sites: [] } }))
  await button('Agente').click()
  await ui.getByRole('group', { name: 'O que testar' }).getByRole('button', { name: 'Aplicativo' }).click()
  await ui.getByLabel('Pedido ao agente').fill('confira o carrinho')
  await ui.getByRole('combobox', { name: 'Aplicativo' }).selectOption('exemplo.loja')
  await button('Iniciar agente').click()
  await ui.locator('.entry.fim, .entry.erro').waitFor({ timeout: 40_000 })
  const log = await ui.getByRole('log').innerText()
  expect(log).toMatch(/Não acionei "Aplicar cupom": Aplicar está nos limites do agente\./)
  await vi.waitFor(() => expect(phone.screen).toBe('carrinho'))
  expect(phone.typed).toBe('QA10')
  expect(phone.applied).toBe('')
  expect(await ui.getByLabel('Não acionado').count()).toBeGreaterThanOrEqual(1)
  expect(log).toContain('Pelos limites do agente, ficou de fora:')
}, 60_000)
