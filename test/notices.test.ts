import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QUIET, readAutostart, setAutostart, startsQuiet } from '../src/main/autostart'
import { Notices } from '../src/main/notices'
import { DEFAULT_PREFERENCES } from '../src/shared/preferences'
import { batchNotice, spendNotice, wantsBatch } from '../src/shared/notices'
import type { AgentState } from '../src/shared/types'

let settings = DEFAULT_PREFERENCES.notices
let away = true
let shown: { title: string; body: string; silent: boolean; place: unknown }[] = []
let notices: Notices
const agent = (patch: Partial<AgentState>) => ({ id: 1, turns: 10, waiting: null, paused: null, testIds: [], bugs: 0, ...patch }) as AgentState
const last = () => shown.at(-1)
const good = { passed: 12, failed: [] }

beforeEach(() => {
  vi.useFakeTimers()
  settings = DEFAULT_PREFERENCES.notices
  away = true
  shown = []
  notices = new Notices({ settings: () => settings, away: () => away, show: (text, { place }) => shown.push({ ...text, place }), project: () => null })
})
afterEach(() => vi.useRealTimers())

it('os textos do grupo seguem o resultado', () => {
  const names = ['Login com senha errada', 'Busca vazia', 'Troca de endereço', 'Outro']
  expect(batchNotice(good)).toEqual({ title: 'Testes concluídos', body: 'Os 12 testes passaram.' })
  expect(batchNotice({ passed: 9, failed: names.slice(0, 3) })).toEqual({ title: '3 testes falharam', body: 'Login com senha errada; Busca vazia; Troca de endereço. De 12 testes.' })
  expect(batchNotice({ passed: 0, failed: names }).body).toBe('Login com senha errada; Busca vazia; Troca de endereço e mais 1. De 4 testes.')
  expect(batchNotice({ passed: 10, failed: [], blocked: [{ name: 'A', reason: 'b' }], skipped: { count: 1, reason: 'c' } })).toEqual({ title: 'Testes concluídos com pendências', body: '10 passaram e 2 não começaram.' })
  expect(batchNotice({ passed: 0, failed: ['Só um'] })).toEqual({ title: '1 teste falhou', body: 'Só um. De 1 teste.' })
})

it('nomes com dado sensível saem mascarados, também no agendado', () => {
  const token = randomUUID()
  const name = `Login de ana${token}@loja.test senha=${token}`
  notices.batch({ passed: 0, failed: [name] })
  notices.scheduled({ passed: 0, failed: [name] })
  notices.scheduled({ passed: 1, failed: [], blocked: [{ name, reason: 'Falta o dado.' }] })
  expect(shown).toHaveLength(3)
  expect(JSON.stringify(shown.map(({ title, body }) => [title, body]))).not.toContain(token)
})

it('com o SentinelQA à frente, nada avisa', () => {
  away = false
  notices.batch({ passed: 0, failed: ['A'] })
  notices.scheduled(good)
  notices.scheduleBroken('x')
  notices.waiting(agent({ waiting: 'Entre no sistema' }))
  notices.agentEnded(agent({}))
  notices.spending(9, 10)
  vi.runAllTimers()
  expect(shown).toEqual([])
})

it('cada opção desliga o seu aviso, e o som é escolhido à parte', () => {
  settings = { batch: 'falha', waiting: false, spend: false, sound: false }
  notices.batch(good)
  notices.waiting(agent({ waiting: 'x' }))
  notices.agentEnded(agent({}))
  notices.spending(9, 10)
  vi.runAllTimers()
  expect(shown).toEqual([])
  notices.batch({ passed: 1, failed: ['A'] })
  expect(last()).toMatchObject({ silent: true, place: { to: 'testes' } })
  settings = { ...settings, batch: 'nunca', sound: true }
  notices.batch({ passed: 1, failed: ['A'] })
  notices.scheduleBroken('x')
  expect(shown).toHaveLength(1)
})

it('o agente à espera não mostra o que a IA escreveu nem repete a mesma pergunta', () => {
  const waiting = `Entre com ${randomUUID()}`
  notices.waiting(agent({ waiting }))
  notices.waiting(agent({ waiting }))
  expect(shown).toEqual([{ title: 'O agente espera você', body: 'Abra o SentinelQA para responder.', silent: false, place: { to: 'agente', agent: 1 } }])
  notices.waiting(agent({ waiting, paused: 'mes' }))
  expect(last()).toMatchObject({ title: 'O agente parou no limite de gasto', body: 'Abra para continuar ou encerrar.' })
  notices.waiting(agent({ id: 2, waiting }))
  expect(shown).toHaveLength(3)
})

it('agentes que terminam juntos viram um aviso, e o da IDE não avisa', () => {
  notices.agentEnded(agent({ testIds: [1, 2], bugs: 1 }))
  notices.agentEnded(agent({ id: 9, turns: null }))
  vi.advanceTimersByTime(5_000)
  expect(shown).toEqual([{ title: 'O agente terminou', body: '2 testes salvos e 1 bug relatado.', silent: false, place: { to: 'agente', agent: 1 } }])
  for (const id of [2, 3, 4]) notices.agentEnded(agent({ id }))
  vi.advanceTimersByTime(5_000)
  expect(shown).toHaveLength(2)
  expect(last()).toMatchObject({ title: '3 agentes terminaram', body: 'Nenhum teste salvo.', place: { to: 'agente', agent: null } })
})

it('o gasto avisa uma vez, ao passar de 80%', () => {
  expect(spendNotice(7.9, { spent: 8, limit: 10 }, new Date(2026, 11, 24))).toEqual({ title: 'Gasto com IA em 80%', body: 'US$ 8,00 de US$ 10,00 em dezembro.' })
  for (const spent of [5, 7.99, 8, 8.5, 9.9, 10, 11]) notices.spending(spent, 10)
  expect(shown).toHaveLength(1)
  // O mês virou, e o gasto recomeça.
  for (const spent of [0.1, 8.2]) notices.spending(spent, 10)
  expect(shown).toHaveLength(2)
  notices.spending(100, null)
  expect(shown).toHaveLength(2)
})

const login = (start: { on: boolean; allowed?: boolean; locked?: boolean; packaged?: boolean }) => {
  const calls: unknown[] = []
  return {
    calls,
    isPackaged: start.packaged ?? true,
    getLoginItemSettings: () => ({ openAtLogin: start.on, executableWillLaunchAtLogin: start.allowed ?? start.on, wasOpenedAtLogin: true }) as never,
    setLoginItemSettings: (item: { openAtLogin?: boolean }) => {
      calls.push(item)
      if (!start.locked) start.on = item.openAtLogin === true
    },
  }
}

it('o início automático mostra o que o sistema diz', () => {
  expect(readAutostart(login({ on: true }), 'win32')).toEqual({ on: true, reason: null })
  // Desligado no Gerenciador de Tarefas.
  expect(readAutostart(login({ on: true, allowed: false }), 'win32').on).toBe(false)
  const system = login({ on: false })
  expect(setAutostart(system, 'win32', true).on).toBe(true)
  expect(system.calls).toEqual([{ openAtLogin: true, enabled: true, args: [QUIET] }])
  expect(() => setAutostart(login({ on: false, locked: true }), 'win32', true)).toThrow('O sistema não deixou mudar o início automático.')
  expect(() => setAutostart(login({ on: false, locked: true }), 'darwin', true)).toThrow('não deixou')
})

it('sem suporte, o início automático diz o motivo e não toca no sistema', () => {
  const linux = login({ on: true })
  expect(readAutostart(linux, 'linux')).toEqual({ on: false, reason: 'O início automático só existe no Windows e no Mac.' })
  expect(() => setAutostart(linux, 'linux', true)).toThrow('só existe')
  expect(() => setAutostart(login({ on: false, packaged: false }), 'win32', true)).toThrow('aplicativo instalado')
  expect(linux.calls).toEqual([])
  expect([startsQuiet(linux, 'win32', ['app', QUIET]), startsQuiet(linux, 'win32', ['app']), startsQuiet(linux, 'darwin', [])]).toEqual([true, false, true])
})

it('no modo de falha, um grupo que não conseguiu rodar também avisa', () => {
  expect(wantsBatch('falha', { failed: [], skipped: { count: 5, reason: 'Sem celular' } })).toBe(true)
  expect(wantsBatch('falha', { failed: [] })).toBe(false)
})
