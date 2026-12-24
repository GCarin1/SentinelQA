import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Answer, Connector } from '../src/main/agents/connectors'
import { confirmReady, selectAi } from '../src/main/agents/task-ai'
import { Automation } from '../src/main/automation'
import { IdeDesk } from '../src/main/ide/desk'
import { createIdeConnector } from '../src/main/ide/connector'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import { CONNECTOR_NAME, type ConnectorId } from '../src/shared/connectors'
import { checkPreferences } from '../src/shared/preferences'
import { priceKey } from '../src/shared/spending'
import { AI_TASKS, taskAi, USUAL_MODELS, type AiTask } from '../src/shared/task-models'
import { DEFAULT_SETTINGS, type AiChoice, type ConnectorStatus } from '../src/shared/types'
import { chrome } from './chrome'

process.env['SENTINELQA_CHROME'] ??= chrome ?? ''

const choice = (connector: ConnectorId, model = ''): AiChoice => ({ connector, model })

interface Fake {
  state: ConnectorStatus['state']
  models: ConnectorStatus['models']
  checks: number
  /** Modelo de cada pedido recebido. */
  asked: string[]
  reply: (prompt: string) => Partial<Answer>
  connector: Connector
}

/** Conexão falsa, que conta cada pedido e cada verificação. */
function fake(id: ConnectorId, ...models: string[]): Fake {
  const ai: Fake = {
    state: 'pronto',
    models: models.map((model) => ({ id: model, label: model })),
    checks: 0,
    asked: [],
    reply: () => ({ text: '{"mensagem":"ok","acoes":[],"bugs":[],"concluido":true}' }),
    connector: {
      id,
      name: CONNECTOR_NAME[id],
      async status() {
        ai.checks++
        return { id, name: CONNECTOR_NAME[id], state: ai.state, detail: ai.state === 'pronto' ? 'Conectado.' : 'Entre na conta.', models: ai.models }
      },
      async ask(prompt: string, model: string) {
        ai.asked.push(model)
        await new Promise((resolve) => setTimeout(resolve, 5))
        return { text: '', costUsd: null, ...ai.reply(prompt) }
      },
    },
  }
  return ai
}

let origin = ''
const server = createServer((_request, response) => response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<!doctype html><title>Loja</title><h1>Loja</h1><button id="novo">Entrar</button>'))
beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  server.closeAllConnections()
  server.close()
})

let store: Store
let automation: Automation
let ais: Record<ConnectorId, ReturnType<typeof fake>>
const connectors = () => Object.fromEntries(Object.entries(ais).map(([id, { connector }]) => [id, connector])) as unknown as Record<ConnectorId, Connector>

beforeEach(() => {
  store = new Store(mkdtempSync(join(tmpdir(), 'tarefas-')))
  ais = {
    claude: fake('claude', 'sonnet', 'haiku'),
    cursor: fake('cursor'),
    anthropic: fake('anthropic', 'm'),
    openai: fake('openai', 'modelo-um', 'modelo-dois'),
    ollama: fake('ollama', 'local'),
    lmstudio: fake('lmstudio'),
    ide: fake('ide', 'cursor'),
  }
  automation = new Automation({ url: '', viewport: { width: 800, height: 600 } } as never, store, () => {}, (wanted) => selectAi(store.settings(), connectors(), wanted))
})
afterEach(async () => {
  automation.stopAll()
  await vi.waitFor(() => expect(automation.agents.every(({ running }) => !running)).toBe(true), 15_000)
  store.close()
})

const choose = (models: Partial<Record<AiTask, AiChoice | null>>) => store.saveSettings({ taskModels: { ...store.settings().taskModels, ...models } })
const start = (more: object = {}) =>
  automation.startAgent({ goal: `Abra ${origin}`, context: '', docs: [], mode: 'tarefa', browser: 'chrome', viewport: null, displayId: null, showWindow: false, useLogin: false, ...more }, null)
const state = (id: number) => automation.agents.find((item) => item.id === id)!
const ended = (id: number) => vi.waitFor(() => expect(state(id).running).toBe(false), { timeout: 20_000, interval: 25 })
const everyone = () => Object.values(ais).flatMap(({ asked }) => asked)
const broken = () =>
  store.addTest({ feature: 'F', name: 'Quebrado', viewport: { width: 800, height: 600 }, steps: [{ action: 'abrir', url: origin }, { action: 'clicar', target: { label: 'Sumido', selectors: ['#sumido'] } }] }).id

describe('a preferência', () => {
  it('começa na IA de sempre em todas as tarefas e aceita só uma conexão que existe', () => {
    expect(DEFAULT_SETTINGS.taskModels).toEqual({ bug: null, corrigir: null, teste: null, explorar: null, tarefa: null })
    for (const task of AI_TASKS) expect(taskAi(DEFAULT_SETTINGS, task)).toEqual(choice('claude', 'sonnet'))
    const taskModels = { ...USUAL_MODELS, bug: choice('claude', 'haiku'), teste: choice('cursor') }
    expect(checkPreferences({ taskModels }).taskModels).toEqual(taskModels)
    // O que vier a mais não é guardado.
    expect(checkPreferences({ taskModels: { ...USUAL_MODELS, bug: { ...choice('claude'), token: 'x' } as AiChoice } }).taskModels.bug).toEqual(choice('claude'))
    for (const bad of [choice('outra' as ConnectorId), choice('openai'), choice('ide')])
      expect(() => checkPreferences({ taskModels: { ...USUAL_MODELS, bug: bad } })).toThrow('Modelo da tarefa')
  })

  it('o perfil não leva a escolha nem troca a deste computador', () => {
    choose({ bug: choice('openai', 'modelo-um') })
    const other = new Store(mkdtempSync(join(tmpdir(), 'tarefas-outro-')))
    other.saveSettings({ taskModels: { ...USUAL_MODELS, bug: choice('claude', 'haiku') }, retries: 2 })
    const { settings } = importProfile(other, exportProfile(store))
    expect(settings).not.toHaveProperty('taskModels')
    other.saveSettings(settings)
    expect(other.settings().taskModels.bug).toEqual(choice('claude', 'haiku'))
    other.close()
  })
})

describe('a escolha de cada tarefa', () => {
  it('vale só para ela, e a troca no pedido vale só para o pedido', async () => {
    choose({ bug: choice('openai', 'modelo-um'), explorar: choice('ollama', 'local') })
    expect(await automation.readyAi('bug')).toEqual(choice('openai', 'modelo-um'))
    expect(await automation.readyAi('explorar')).toEqual(choice('ollama', 'local'))
    // A de sempre não é verificada antes, como já era.
    expect(await automation.readyAi('teste')).toEqual(choice('claude', 'sonnet'))
    expect(ais.claude.checks).toBe(0)
    const before = store.settings()
    expect(await automation.readyAi('bug', choice('claude', 'haiku'))).toEqual(choice('claude', 'haiku'))
    expect(store.settings()).toEqual(before)
    expect(await automation.readyAi('bug')).toEqual(choice('openai', 'modelo-um'))
  })

  it.each([
    ['sem login', () => (ais.cursor.state = 'sem-login'), choice('cursor'), 'Cursor, não conectada. Entre na conta. Conecte de novo ou volte à IA de sempre'],
    ['desligada', () => (ais.ollama.state = 'desligado'), choice('ollama', 'local'), 'Ollama, local, não conectada.'],
    ['com o modelo removido', () => {}, choice('openai', 'modelo-antigo'), 'OpenAI ou compatível, modelo-antigo: este modelo não está mais disponível.'],
    ['que não existe', () => {}, choice('outra' as ConnectorId, 'x'), 'Esta conexão de IA não existe.'],
    ['de IDE desconectada', () => (ais.ide.models = [{ id: 'cursor', label: 'Cursor', unavailable: 'conecte em Configurações' }]), choice('ide', 'cursor'), 'Cursor, na IDE, não conectada.'],
  ])('uma conexão %s é recusada com o motivo, e nenhuma IA recebe o pedido', async (_, prepare, wanted, reason) => {
    prepare()
    choose({ corrigir: wanted, tarefa: wanted, bug: wanted })
    for (const task of ['bug', 'tarefa', 'corrigir'] as const) await expect(automation.readyAi(task)).rejects.toThrow(reason)
    await expect(automation.proposeRepair(broken())).rejects.toThrow(reason)
    expect(everyone()).toEqual([])
    // A escolha continua a da pessoa.
    expect(store.settings().taskModels.bug).toEqual(wanted)
  })

  it('só com a IDE liberada, a escolha antiga é recusada, fica guardada e volta ao desligar', async () => {
    choose({ bug: choice('openai', 'modelo-um') })
    store.saveSettings({ ideOnly: true, models: { ...DEFAULT_SETTINGS.models, ide: 'cursor' } })
    await expect(automation.readyAi('bug')).rejects.toThrow('Só a IDE está liberada')
    await expect(automation.readyAi('teste', choice('claude'))).rejects.toThrow('Só a IDE está liberada')
    expect(() => start({ ai: choice('claude') })).toThrow('Só a IDE está liberada')
    // Verificar abriria o programa que a pessoa bloqueou.
    expect([ais.openai.checks, ais.claude.checks]).toEqual([0, 0])
    expect(await automation.readyAi('teste')).toEqual(choice('ide', 'cursor'))
    store.saveSettings({ ideOnly: false })
    expect(await automation.readyAi('bug')).toEqual(choice('openai', 'modelo-um'))
  })

  it('uma verificação que falha recusa, e uma lista de modelos vazia não acusa o modelo', async () => {
    const failing = { ...ais.openai.connector, status: () => Promise.reject(new Error('sem rede')) }
    await expect(confirmReady(failing, 'modelo-um', 'escolha outra IA')).rejects.toThrow('Não foi possível verificar: sem rede')
    await expect(confirmReady(ais.cursor.connector, 'qualquer', 'escolha outra IA')).resolves.toBeUndefined()
    await expect(confirmReady(ais.openai.connector, '', 'escolha outra IA')).rejects.toThrow('Escolha o modelo')
  })

  it('uma IDE que já fala com o aplicativo está pronta, mesmo sem estar na lista', async () => {
    const desk = new IdeDesk(() => {}, async () => {})
    const ide = createIdeConnector(desk, async () => [])
    await expect(confirmReady(ide, 'outra-ide', 'escolha outra IA')).rejects.toThrow('não conectada')
    vi.spyOn(desk, 'state', 'get').mockReturnValue({ ...desk.state, online: ['outra-ide'] })
    await expect(confirmReady(ide, 'outra-ide', 'escolha outra IA')).resolves.toBeUndefined()
  })
})

describe('gasto e tamanho', () => {
  it('o mês esgotado recusa a tarefa cobrada e deixa passar a do modelo local', async () => {
    store.saveSettings({ spendLimits: { run: null, month: 1 } })
    store.addSpending('outro', 'Claude', 1)
    choose({ tarefa: choice('ollama', 'local'), corrigir: choice('openai', 'modelo-um') })
    // A geral é cobrada, mas não é a desta tarefa.
    const id = start()
    await ended(id)
    expect(ais.ollama.asked).toEqual(['local'])
    expect(() => start({ mode: 'teste' })).toThrow('acabaram')
    await expect(automation.proposeRepair(broken())).rejects.toThrow('acabaram')
    expect(everyone()).toEqual(['local'])
  }, 40_000)

  it('o custo usa o preço do modelo da tarefa, o agente para no limite, e o teto do pedido é o da conexão dela', async () => {
    choose({ tarefa: choice('openai', 'modelo-um') })
    store.saveSettings({
      spendLimits: { run: 2, month: null },
      contextLimits: { remote: 20_000, local: 12_000 },
      prices: { [priceKey('openai', 'modelo-um')]: { priceIn: 1, priceOut: 1 }, [priceKey('claude', 'sonnet')]: { priceIn: 50, priceOut: 50 } },
    })
    ais.openai.reply = () => ({ text: `{"mensagem":"ok","acoes":[{"acao":"abrir","url":"${origin}"}],"bugs":[],"concluido":false}`, usage: { input: 900_000, output: 100_000 } })
    const id = start()
    await vi.waitFor(() => expect(state(id).paused).toBe('execucao'), { timeout: 20_000, interval: 25 })
    expect([state(id).costUsd, ais.openai.asked]).toEqual([2, ['modelo-um', 'modelo-um']])
    automation.stopAgent(id)
    await ended(id)
    expect(store.runs('2000-01-01')[0]).toMatchObject({ connector: 'OpenAI ou compatível', model: 'modelo-um', costUsd: 2, context: { limit: 20_000 } })
    choose({ tarefa: choice('ollama', 'local') })
    await ended(start())
    expect(store.runs('2000-01-01').find(({ connector }) => connector === 'Ollama')).toMatchObject({ context: { limit: 12_000 } })
  }, 40_000)
})

describe('em andamento', () => {
  it('o agente e os que ele abre continuam na mesma IA quando a configuração muda', async () => {
    choose({ tarefa: choice('openai', 'modelo-um') })
    let first = true
    ais.openai.reply = (prompt) => {
      if (first && prompt.includes('outros_agentes')) {
        first = false
        // A pessoa muda a configuração enquanto a IA pensa.
        choose({ tarefa: choice('claude', 'haiku') })
        return { text: `{"mensagem":"dividido","acoes":[{"acao":"abrir","url":"${origin}"}],"bugs":[],"concluido":false,"outros_agentes":[{"tela":"celular","pedido":"Confira ${origin} no celular"}]}` }
      }
      return { text: '{"mensagem":"ok","acoes":[],"bugs":[],"concluido":true}' }
    }
    start({ goal: `Abra ${origin} nas visões notebook e celular` })
    await vi.waitFor(() => expect(automation.agents.length === 2 && automation.agents.every(({ running }) => !running)).toBe(true), { timeout: 30_000, interval: 50 })
    expect(automation.agents.map(({ connector, model }) => [connector, model])).toEqual([['openai', 'modelo-um'], ['openai', 'modelo-um']])
    expect(ais.openai.asked.length).toBeGreaterThanOrEqual(3)
    expect(ais.claude.asked).toEqual([])
  }, 60_000)

  it('a correção usa a IA da tarefa, ou a do pedido sem mudar a preferência', async () => {
    store.saveSettings({ testBrowser: 'chrome', testWindow: false })
    choose({ corrigir: choice('openai', 'modelo-dois') })
    for (const ai of [ais.openai, ais.claude]) ai.reply = (prompt) => ({ text: `{"ref":${/\[?(\d+)\]?[^\n]*Entrar/.exec(prompt)?.[1] ?? 0}}` })
    const id = broken()
    const before = store.settings()
    await automation.proposeRepair(id)
    await automation.proposeRepair(id, choice('claude', 'haiku'))
    expect([ais.openai.asked, ais.claude.asked]).toEqual([['modelo-dois'], ['haiku']])
    expect(store.settings()).toEqual(before)
  }, 60_000)
})
