import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { strFromU8, unzipSync } from 'fflate'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { spent, type Answer, type Connector } from '../src/main/agents/connectors'
import { Automation } from '../src/main/automation'
import { exportProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import {
  checkPrices,
  checkSpendLimits,
  costOf,
  hasKnownCost,
  isNear,
  isOver,
  monthStart,
  parseAmount,
  percentOf,
  priceKey,
  stoppedText,
  usd,
} from '../src/shared/spending'
import type { AgentState } from '../src/shared/types'
import { chrome } from './chrome'

process.env['SENTINELQA_CHROME'] ??= chrome ?? ''

describe('as regras', () => {
  it.each([
    ['', null],
    ['  ', null],
    ['US$', null],
    ['1', 1],
    ['0,50', 0.5],
    ['0.50', 0.5],
    ['US$ 2,5', 2.5],
    ['1.000,50', 1000.5],
    ['1.234.567,00', 1234567],
    ['0.001', 0.001],
    ['1.000', NaN],
    ['12.500', NaN],
    ['-1', NaN],
    ['dez', NaN],
    ['1e3', NaN],
    ['0x10', NaN],
    ['1,2,3', NaN],
    ['1.00,5', NaN],
    ['10000.000,5', NaN],
    ['Infinity', NaN],
    [',5', NaN],
  ])('parseAmount(%j) dá %s', (text, value) => expect(parseAmount(text)).toBe(value))

  it('limite zero, negativo, NaN ou texto é recusado, e vazio é sem limite', () => {
    for (const bad of [0, -1, NaN, '1', undefined, 0.001]) {
      expect(() => checkSpendLimits({ run: bad as number, month: null }), String(bad)).toThrow('maior que zero')
      expect(() => checkSpendLimits({ run: null, month: bad as number }), String(bad)).toThrow('maior que zero')
    }
    expect(checkSpendLimits({ run: null, month: null })).toEqual({ run: null, month: null })
    expect(checkSpendLimits({ run: 0.01, month: 50 })).toEqual({ run: 0.01, month: 50 })
  })

  it('preço negativo, NaN ou texto é recusado', () => {
    for (const bad of [-1, NaN, Infinity, '3', null, undefined])
      expect(() => checkPrices({ 'anthropic/m': { priceIn: bad as number, priceOut: 1 } }), String(bad)).toThrow('preços')
    expect(checkPrices({ 'anthropic/m': { priceIn: 3, priceOut: 15 } })).toEqual({ 'anthropic/m': { priceIn: 3, priceOut: 15 } })
  })

  it('o custo é o informado, depois o consumo pelo preço, depois desconhecido', () => {
    const price = { priceIn: 3, priceOut: 15 }
    const usage = { input: 1_000_000, output: 200_000 } as never
    expect(costOf({ costUsd: 0.25, usage }, price)).toBe(0.25)
    expect(costOf({ costUsd: 0, usage }, price)).toBe(0)
    expect(costOf({ costUsd: null, usage }, price)).toBeCloseTo(6)
    expect(costOf({ costUsd: null, usage }, undefined)).toBeNull()
    expect(costOf({ costUsd: null }, price)).toBeNull()
  })

  it('o aviso vai de 80% até antes de 100%, sem arredondar para cima', () => {
    const at = (spentUsd: number) => ({ spent: spentUsd, limit: 1 })
    expect([0.79, 0.8, 0.999, 1, 1.2].map((value) => [isNear(at(value)), isOver(at(value))])).toEqual([[false, false], [true, false], [true, false], [false, true], [false, true]])
    expect(percentOf(at(0.999))).toBe(99)
    expect(percentOf({ spent: 0.57, limit: 1 })).toBe(57)
    expect(isOver({ spent: 0.1 + 0.2, limit: 0.3 })).toBe(true)
    // Três respostas de 0,10 somam o limite, apesar do ponto flutuante.
    expect(isOver({ spent: 0.7 + 0.1, limit: 0.8 })).toBe(true)
    // 4 x 0,01 fica um pouco abaixo de 80% de 0,05 em ponto flutuante.
    const cents = { spent: 0.01 + 0.01 + 0.01 + 0.01, limit: 0.05 }
    expect([isNear(cents), isOver(cents), percentOf(cents)]).toEqual([true, false, 80])
    expect([isNear({ spent: 0.0399, limit: 0.05 }), isOver({ spent: 0.0499, limit: 0.05 })]).toEqual([false, false])
    expect(usd(0.001)).toContain('0,001')
  })

  it('só tem custo conhecido o que informa o custo ou tem preço', () => {
    const settings = { prices: { [priceKey('openai', 'm')]: { priceIn: 1, priceOut: 1 } }, ideModels: {} }
    expect(hasKnownCost({ connector: 'claude', model: '' }, settings)).toBe(true)
    expect(hasKnownCost({ connector: 'openai', model: 'm' }, settings)).toBe(true)
    expect(hasKnownCost({ connector: 'openai', model: 'outro' }, settings)).toBe(false)
    expect(hasKnownCost({ connector: 'anthropic', model: 'm' }, settings)).toBe(false)
    expect(hasKnownCost({ connector: 'cursor', model: '' }, settings)).toBe(false)
  })
})

// ---- Agentes com um conector falso e um navegador de verdade

let origin = ''
const server = createServer((_request, response) => response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<!doctype html><title>Loja</title><h1>Loja</h1>'))
beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  server.closeAllConnections()
  server.close()
})

type Reply = { cost?: number | null; usage?: { input: number; output: number }; done?: boolean; text?: string; fail?: string }

/** Uma IA que cobra o que o caso pedir e conta cada pedido. */
function fake(id: Connector['id'] = 'claude', name = 'Claude') {
  const ai = {
    calls: 0,
    paid: 0,
    reply: (_prompt: string): Reply => ({ cost: 0.4 }),
    connector: {
      id,
      name,
      status: async () => ({}) as never,
      async ask(prompt: string): Promise<Answer> {
        ai.calls++
        const { cost = null, usage, done = false, text, fail } = ai.reply(prompt)
        ai.paid += cost ?? 0
        await new Promise((resolve) => setTimeout(resolve, 5))
        const used = { costUsd: cost, ...(usage && { usage: usage as never }) }
        if (fail) throw spent(new Error(fail), used)
        return { text: text ?? JSON.stringify({ mensagem: 'ok', acoes: done ? [] : [{ acao: 'abrir', url: origin }], bugs: [], concluido: done }), ...used }
      },
    } satisfies Connector,
  }
  return ai
}

let store: Store
let automation: Automation
let ai: ReturnType<typeof fake>
let local: ReturnType<typeof fake>
let notices: AgentState[]
/** O gasto do mês em cada aviso de mudança: nunca pode passar do que a IA cobrou. */
let months: number[]
const embedded = { url: '', viewport: { width: 800, height: 600 } } as never

beforeEach(() => {
  store = new Store(mkdtempSync(join(tmpdir(), 'gasto-')))
  ai = fake()
  local = fake('ollama', 'Ollama')
  notices = []
  months = []
  automation = new Automation(
    embedded,
    store,
    (event) => void (event === 'agents' && automation && months.push(automation.spending.month())),
    (choice) => ({ connector: choice?.connector === 'ollama' ? local.connector : ai.connector, model: choice?.model ?? '' }),
  )
  automation.onWaiting = (state) => notices.push(state)
})
afterEach(async () => {
  automation.stopAll()
  await vi.waitFor(() => expect(automation.agents.every(({ running }) => !running)).toBe(true), 15_000)
  store.close()
})

const limits = (run: number | null, month: number | null = null) => store.saveSettings({ spendLimits: { run, month } })
const start = (more: object = {}) =>
  automation.startAgent({ goal: `Abra ${origin}`, context: '', docs: [], mode: 'tarefa', browser: 'chrome', viewport: null, displayId: null, showWindow: false, useLogin: false, ...more }, null)
const state = (id: number) => automation.agents.find((item) => item.id === id)!
const paused = (id: number, kind: 'execucao' | 'mes') => vi.waitFor(() => expect([state(id).paused, state(id).running, state(id).paused === kind ? '' : JSON.stringify([ai.calls, state(id).turn, state(id).costUsd, state(id).entries.slice(-3)])]).toEqual([kind, true, '']), { timeout: 20_000, interval: 25 })
const ended = (id: number) => vi.waitFor(() => expect(state(id).running).toBe(false), { timeout: 20_000, interval: 25 })
const still = () => new Promise((resolve) => setTimeout(resolve, 600))
const runs = () => store.runs('2000-01-01')
/** Um pedido à IA feito agora, fora dos agentes. */
let works = 0
const paid = (cost: number | null, name = 'Claude') => store.addSpending(`outro-${++works}`, name, cost)
/** Roda como se a hora fosse outra. Só a data muda: as esperas seguem normais. */
const at = (time: Date, run: () => void) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    vi.setSystemTime(time)
    run()
  } finally {
    vi.useRealTimers()
  }
}
const finishNext = () => (ai.reply = () => ({ cost: 0.1, done: true }))

describe('o mês', () => {
  it('conta desde a meia-noite local do dia 1º', () => {
    const first = monthStart()
    expect([first.getDate(), first.getHours(), first.getMinutes(), first.getSeconds(), first.getMilliseconds()]).toEqual([1, 0, 0, 0, 0])
    at(new Date(first.getTime() - 1), () => paid(5))
    at(first, () => paid(2))
    paid(1)
    expect(automation.spending.month()).toBeCloseTo(3)
  })

  it('na virada do mês o gasto recomeça e um pedido volta a ser aceito', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59))
      limits(null, 1)
      paid(1)
      expect(() => automation.spending.check(ai.connector)).toThrow('dezembro')
      vi.setSystemTime(new Date(2027, 0, 1, 0, 0, 1))
      expect(automation.spending.month()).toBe(0)
      expect(() => automation.spending.check(ai.connector)).not.toThrow()
    } finally {
      vi.useRealTimers()
    }
  })

  it('esgotado, recusa agente e correção antes de abrir navegador, e o modelo local passa', async () => {
    limits(null, 1)
    paid(1)
    expect(() => start()).toThrow(/acabaram.*modelo local/)
    expect(automation.agents).toEqual([])
    const test = store.addTest({ feature: 'F', name: 'N', viewport: null, steps: [{ action: 'abrir', url: origin }] })
    await expect(automation.proposeRepair(test.id)).rejects.toThrow('acabaram')
    expect(ai.calls).toBe(0)
    local.reply = () => ({ done: true })
    const id = start({ ai: { connector: 'ollama', model: '' } })
    await ended(id)
    expect(local.calls).toBe(1)
    expect(state(id).entries.at(-1)!.kind).toBe('fim')
  })

  it('a visão soma por conexão e separa o que não tem custo', () => {
    paid(2)
    paid(null)
    paid(1, 'OpenAI')
    // Duas respostas do mesmo trabalho são uma execução.
    store.addSpending('um', 'OpenAI', 0.5)
    store.addSpending('um', 'OpenAI', null)
    expect(automation.spending.view()).toEqual({
      spent: 3.5,
      limit: null,
      sources: [
        { name: 'Claude', runs: 2, costUsd: 2, unpriced: 1 },
        { name: 'OpenAI', runs: 2, costUsd: 1.5, unpriced: 1 },
      ],
    })
  })
})

describe('o gasto não se perde', () => {
  it('fechar o aplicativo com um agente parado mantém o gasto e o histórico', async () => {
    limits(null, 1)
    const dir = mkdtempSync(join(tmpdir(), 'gasto-'))
    store.close()
    store = new Store(dir)
    limits(null, 1)
    const own = new Automation(embedded, store, () => {}, () => ({ connector: ai.connector, model: '' }))
    const id = own.startAgent({ goal: `Abra ${origin}`, context: '', docs: [], mode: 'tarefa', browser: 'chrome', viewport: null, displayId: null, showWindow: false, useLogin: false }, null)
    await vi.waitFor(() => expect(own.agents.find((item) => item.id === id)!.paused).toBe('mes'), { timeout: 20_000, interval: 25 })
    own.close()
    store.close()
    await vi.waitFor(() => expect(own.agents[0]!.running).toBe(false), 15_000)
    store = new Store(dir)
    expect(store.runs('2000-01-01')).toMatchObject([{ kind: 'agente', ok: false, message: 'O aplicativo foi fechado.', costUsd: expect.closeTo(1.2) }])
    const again = new Automation(embedded, store, () => {}, () => ({ connector: ai.connector, model: '' }))
    expect(again.spending.month()).toBeCloseTo(1.2)
    expect(() => again.spending.check(ai.connector)).toThrow('acabaram')
  }, 60_000)

  it('cada resposta conta no mês em que chegou', () => {
    limits(null, 1)
    at(new Date(2026, 11, 31, 23, 59), () => store.addSpending('agente', 'Claude', 1.2))
    at(new Date(2027, 0, 1, 0, 5), () => {
      expect(automation.spending.month()).toBe(0)
      store.addSpending('agente', 'Claude', 2)
      expect(automation.spending.month()).toBe(2)
      expect(() => automation.spending.check(ai.connector)).toThrow('janeiro')
    })
  })

  it('o gasto de antes desta versão é aproveitado', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gasto-'))
    const old = new Store(dir)
    old.addRun({ kind: 'agente', title: 't', startedAt: new Date().toISOString(), durationMs: 1, ok: true, message: null, connector: 'Claude', model: null, costUsd: 0.7, browser: null, actions: [] })
    old.addRun({ kind: 'teste', title: 't', startedAt: new Date().toISOString(), durationMs: 1, ok: true, message: null, connector: null, model: null, costUsd: null, browser: null, actions: [] })
    old.close()
    const file = new DatabaseSync(join(dir, 'sentinelqa.db'))
    file.exec('DROP TABLE spending')
    file.close()
    for (let round = 0; round < 2; round++) {
      const next = new Store(dir)
      expect(next.spendingSince(monthStart().toISOString())).toEqual([{ name: 'Claude', runs: 1, costUsd: 0.7, unpriced: 0 }])
      next.close()
    }
  })

  it('um pedido sem custo conhecido aparece, em vez de contar zero', async () => {
    ai.reply = () => (ai.calls === 1 ? { cost: 0.4 } : { cost: null, done: true })
    const id = start()
    await ended(id)
    expect(state(id)).toMatchObject({ costUsd: 0.4, unpriced: 1 })
    expect(automation.spending.view().sources).toEqual([{ name: 'Claude', runs: 1, costUsd: 0.4, unpriced: 1 }])
  })

  it('os limites e os preços não vão no perfil', () => {
    store.saveSettings({ spendLimits: { run: 1, month: 9 }, prices: { 'openai/x': { priceIn: 1, priceOut: 2 } } })
    expect(strFromU8(unzipSync(exportProfile(store))['perfil.json']!)).not.toMatch(/spendLimits|prices/)
  })
})

describe('o teto por execução', () => {
  it('para antes do próximo pedido, com um aviso só, e orientar ou concluir não retoma', async () => {
    limits(1)
    const id = start()
    await paused(id, 'execucao')
    expect(ai.calls).toBe(3)
    expect(state(id).waiting).toBe('O agente parou: chegou ao limite de US$ 1,00 por execução')
    automation.instruct(id, 'Siga em frente')
    automation.resume(id)
    automation.conclude(id)
    automation.limitsChanged()
    automation.limitsChanged()
    await still()
    expect(ai.calls).toBe(3)
    expect(state(id).paused).toBe('execucao')
    expect(notices).toHaveLength(1)
  })

  it('aumentar exige mais que o gasto, salva o limite e retoma', async () => {
    limits(1)
    const id = start()
    await paused(id, 'execucao')
    for (const limit of [1.2, 1, 0, -1, NaN]) expect(() => automation.continue(id, { way: 'aumentar', limit }), String(limit)).toThrow()
    expect(store.settings().spendLimits.run).toBe(1)
    expect(ai.calls).toBe(3)
    finishNext()
    automation.continue(id, { way: 'aumentar', limit: 5 })
    await ended(id)
    expect([ai.calls, store.settings().spendLimits.run, state(id).paused, state(id).waiting]).toEqual([4, 5, null, null])
  })

  it('só esta execução dispensa o teto sem mudar o limite', async () => {
    limits(1)
    const id = start()
    await paused(id, 'execucao')
    ai.reply = () => ({ cost: 0.4, done: ai.calls >= 7 })
    automation.continue(id, { way: 'so-esta' })
    await ended(id)
    expect([ai.calls, store.settings().spendLimits.run, notices.length, state(id).gauges]).toEqual([7, 1, 1, []])
  })

  it('parar encerra com o aviso e grava o gasto uma vez', async () => {
    limits(1)
    const id = start()
    await paused(id, 'execucao')
    automation.continue(id, { way: 'parar' })
    await ended(id)
    expect([ai.calls, state(id).paused, state(id).waiting]).toEqual([3, null, null])
    expect(state(id).entries.at(-1)).toMatchObject({ kind: 'erro', text: stoppedText(0) })
    expect(runs()).toHaveLength(1)
    expect(runs()[0]).toMatchObject({ kind: 'agente', ok: false, costUsd: expect.closeTo(1.2) })
    expect(automation.spending.month()).toBeCloseTo(1.2)
    expect(() => automation.continue(id, { way: 'so-esta' })).toThrow('não está parado')
  })

  it('interromper funciona, e o agente encerrado deixa de estar parado no teto', async () => {
    limits(1)
    const id = start()
    await paused(id, 'execucao')
    automation.stopAgent(id)
    await ended(id)
    expect(ai.calls).toBe(3)
    expect({ paused: state(id).paused, waiting: state(id).waiting }).toEqual({ paused: null, waiting: null })
  })

  it('uma escolha sobre um agente já interrompido não vale nem muda o limite', async () => {
    limits(1)
    const id = start()
    await paused(id, 'execucao')
    automation.stopAgent(id)
    await ended(id)
    expect(() => automation.continue(id, { way: 'aumentar', limit: 9 })).toThrow()
    expect(store.settings().spendLimits.run).toBe(1)
  })

  it('tirar o limite em Configurações libera quem está parado', async () => {
    limits(1)
    const id = start()
    await paused(id, 'execucao')
    finishNext()
    limits(null)
    automation.limitsChanged()
    await ended(id)
    expect(ai.calls).toBe(4)
  })

  it('a resposta que encerra o trabalho e passa do teto não para o agente', async () => {
    limits(1)
    ai.reply = () => ({ cost: 3, done: true })
    const id = start()
    await ended(id)
    expect([ai.calls, state(id).paused, notices.length]).toEqual([1, null, 0])
    expect(runs()[0]).toMatchObject({ ok: true, costUsd: 3 })
  })

  it('o que foi cobrado por uma resposta inválida ou uma falha também conta', async () => {
    limits(1)
    ai.reply = () => (ai.calls === 1 ? { cost: 0.6, text: 'não sei' } : { cost: 0.6, text: 'de novo não' })
    const id = start()
    await paused(id, 'execucao')
    expect([ai.calls, state(id).costUsd]).toEqual([2, 1.2])
    automation.stopAgent(id)
    await ended(id)
    ai.reply = () => ({ cost: 0.3, fail: 'a conexão caiu' })
    const other = start()
    await ended(other)
    expect(state(other).costUsd).toBeCloseTo(0.3)
    expect(automation.spending.month()).toBeCloseTo(1.5)
  })

  it('sem custo conhecido não conta nem para, e com preço informado conta pelo consumo', async () => {
    limits(1, 1)
    ai = fake('openai', 'OpenAI')
    ai.reply = () => ({ cost: null, usage: { input: 1_000_000, output: 0 }, done: ai.calls >= 3 })
    const free = start({ ai: { connector: 'openai', model: 'm' } })
    await ended(free)
    expect([ai.calls, state(free).costUsd, automation.spending.month()]).toEqual([3, null, 0])
    store.saveSettings({ prices: { [priceKey('openai', 'm')]: { priceIn: 0.6, priceOut: 1 } } })
    ai.calls = 0
    ai.reply = () => ({ cost: null, usage: { input: 1_000_000, output: 0 } })
    const priced = start({ ai: { connector: 'openai', model: 'm' } })
    await paused(priced, 'execucao')
    expect([ai.calls, state(priced).costUsd]).toEqual([2, 1.2])
  })
})

describe('o teto do mês', () => {
  it('para os dois agentes sem pedido a mais, um aviso cada, e aumentar libera os dois sem contar duas vezes', async () => {
    limits(null, 1)
    const one = start()
    const two = start()
    await paused(one, 'mes')
    await paused(two, 'mes')
    const asked = ai.calls
    await still()
    expect(ai.calls).toBe(asked)
    // No máximo o pedido que cada um já tinha em andamento passa do teto.
    expect(ai.paid).toBeLessThan(1 + 2 * 0.4 + 1e-9)
    expect(notices.map(({ id }) => id).sort()).toEqual([one, two])
    expect(automation.spending.month()).toBeCloseTo(ai.paid)
    finishNext()
    automation.continue(one, { way: 'aumentar', limit: 10 })
    await ended(one)
    await ended(two)
    expect(automation.spending.month()).toBeCloseTo(ai.paid)
    expect(Math.max(...months)).toBeLessThanOrEqual(ai.paid + 1e-9)
    expect(automation.spending.view().sources).toEqual([{ name: 'Claude', runs: 2, costUsd: expect.closeTo(ai.paid), unpriced: 0 }])
  })

  it('só esta execução libera um agente, o outro continua parado e um novo é recusado', async () => {
    limits(null, 1)
    const one = start()
    const two = start()
    await paused(one, 'mes')
    await paused(two, 'mes')
    ai.reply = () => ({ cost: 0.1, done: true })
    const asked = ai.calls
    automation.continue(one, { way: 'so-esta' })
    await ended(one)
    await still()
    expect([ai.calls, state(two).paused]).toEqual([asked + 1, 'mes'])
    expect(() => start()).toThrow('acabaram')
  })

  it('com os dois tetos, pergunta um de cada vez', async () => {
    limits(1, 1)
    const id = start()
    await paused(id, 'execucao')
    automation.continue(id, { way: 'aumentar', limit: 5 })
    await paused(id, 'mes')
    expect(ai.calls).toBe(3)
    expect(state(id).waiting).toContain('acabaram')
    finishNext()
    automation.continue(id, { way: 'aumentar', limit: 5 })
    await ended(id)
    expect([ai.calls, notices.map(({ paused: kind }) => kind)]).toEqual([4, ['execucao', 'mes']])
  })

  it('dispensar o mês não dispensa o limite por execução', async () => {
    limits(2, 1)
    const id = start()
    await paused(id, 'mes')
    automation.continue(id, { way: 'so-esta' })
    await paused(id, 'execucao')
    expect(ai.calls).toBe(5)
  })

  it('o texto de bug que esgota o mês para o agente antes do pedido seguinte', async () => {
    limits(null, 5)
    let first = true
    ai.reply = () => {
      if (first) paid(10)
      first = false
      return { cost: 0.1 }
    }
    const id = start()
    await paused(id, 'mes')
    expect(ai.calls).toBe(1)
    // O valor pedido para continuar precisa passar do que já foi gasto de verdade.
    expect(() => automation.continue(id, { way: 'aumentar', limit: 10.05 })).toThrow('maior que')
  })
})

describe('na virada do mês', () => {
  it('o agente parado no mês segue sozinho', async () => {
    limits(null, 1)
    // A conferência periódica também é simulada, para o teste não esperar por ela.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    try {
      const id = start()
      await paused(id, 'mes')
      vi.advanceTimersByTime(60_000)
      expect(state(id).paused).toBe('mes')
      finishNext()
      vi.setSystemTime(new Date(monthStart().getFullYear(), monthStart().getMonth() + 1, 1, 0, 10))
      vi.advanceTimersByTime(30_000)
      await ended(id)
      expect(state(id).entries.at(-1)!.kind).toBe('fim')
    } finally {
      vi.useRealTimers()
    }
  }, 30_000)
})

describe('a correção por IA', () => {
  it('confere o mês de novo depois de reproduzir o teste', async () => {
    store.saveSettings({ testBrowser: 'chrome', testWindow: false, spendLimits: { run: null, month: 1 } })
    const work = expect(automation.proposeRepair(broken())).rejects.toThrow('acabaram')
    paid(5)
    await work
    expect(ai.calls).toBe(0)
  }, 60_000)

  const broken = () =>
    store.addTest({ feature: 'F', name: 'Quebrado', viewport: { width: 800, height: 600 }, steps: [{ action: 'abrir', url: origin }, { action: 'clicar', target: { label: 'Sumido', selectors: ['#sumido'] } }] }).id

  it.each([
    ['quando responde', { cost: 0.25, text: '{"ref":99}' }],
    ['quando falha', { cost: 0.25, fail: 'sem resposta' }],
  ])('entra no histórico com o custo, %s', async (_, reply) => {
    store.saveSettings({ testBrowser: 'chrome', testWindow: false })
    ai.reply = () => reply
    await expect(automation.proposeRepair(broken())).rejects.toThrow()
    expect(ai.calls).toBe(1)
    expect(runs()).toMatchObject([{ kind: 'texto', title: 'Correção do teste Quebrado', costUsd: 0.25, connector: 'Claude' }])
    expect(automation.spending.month()).toBe(0.25)
  }, 60_000)
})
