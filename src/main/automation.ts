import { TESTING_KNOWLEDGE, selectKnowledge } from '../shared/knowledge'
import { describeStep, type Step, type TestCase } from '../shared/steps'
import type { BrowserId } from '../shared/browsers'
import type { AgentEntry, AgentOptions, AgentState, BugText, Events, Rect, Repair, Viewport } from '../shared/types'
import type { Answer, Connector } from './agents/connectors'
import { buildAgentPrompt, buildRepairPrompt, parseTurn, toStep, type AgentTurn } from './agents/protocol'
import type { SiteBrowser } from './browsers/embedded'
import { ExternalBrowser } from './browsers/external'
import type { BrowserPort } from './browsers/port'
import { Cancelled, Driver, type PageSnapshot } from './driver'
import type { Store } from './store'

const MAX_TURNS = 25
/** Cada navegador externo consome algumas centenas de MB de memória. */
const MAX_AGENTS = 6
const CHECKS = /^(ver-|nao-ver|requisicao)/

type Emit = <K extends 'agents' | 'preview' | 'testProgress'>(event: K, payload: Events[K]) => void
type AskModel = { connector: Connector; model: string }
type Position = Pick<Rect, 'x' | 'y'>

interface Target {
  browser: BrowserId
  viewport: Viewport
  visible: boolean
  position: Position | null
}

interface Session {
  state: AgentState
  controller: AbortController
  /** Orientações do usuário ainda não entregues à IA. */
  inbox: string[]
}

/** O que uma rodada de agente precisa ter à mão. */
interface Context {
  session: Session
  port: BrowserPort
  driver: Driver
  signal: AbortSignal
  ask: (prompt: string) => Promise<Answer>
  steps: Step[]
  actions: { text: string; ok: boolean }[]
  history: string[]
}

const abortMessage = (signal: AbortSignal): string => (signal.reason as Error).message

/** Coordena agentes e testes. Os navegadores externos rodam em paralelo; o embutido atende um por vez. */
export class Automation {
  private sessions: Session[] = []
  private tests = new Map<number, { controller: AbortController; step: number }>()
  private embeddedBusy = false
  private nextId = 1

  constructor(
    private embedded: SiteBrowser,
    private store: Store,
    private emit: Emit,
    private model: () => AskModel,
  ) {}

  get agents(): AgentState[] {
    return this.sessions.map(({ state }) => state)
  }

  stopAll(): void {
    for (const { controller } of [...this.sessions, ...this.tests.values()]) controller.abort(new Cancelled())
  }

  /** Abre o navegador escolhido, entrega ao trabalho e fecha no fim. */
  private async withBrowser<T>(
    { browser, viewport, visible, position }: Target,
    controller: AbortController,
    work: (port: BrowserPort) => Promise<T>,
  ): Promise<T> {
    if (browser === 'embutido') {
      if (this.embeddedBusy) throw new Error('O navegador embutido já está em uso. Escolha outro navegador ou espere terminar.')
      this.embeddedBusy = true
      try {
        return await this.embedded.automate(viewport, () => work(this.embedded))
      } finally {
        this.embeddedBusy = false
      }
    }
    const external = await ExternalBrowser.launch({ id: browser, viewport, visible, position })
    external.onClosed = () => controller.abort(new Error('A janela do navegador foi fechada.'))
    const close = () => void external.close()
    controller.signal.addEventListener('abort', close)
    try {
      return await work(external)
    } finally {
      controller.signal.removeEventListener('abort', close)
      await external.close()
    }
  }

  // ---- Testes ----

  /** Reserva o teste, para que ele não rode nem seja corrigido duas vezes ao mesmo tempo. */
  private async withTest<T>(id: number, work: (test: TestCase, target: Target, controller: AbortController) => Promise<T>): Promise<T> {
    if (this.tests.has(id)) throw new Error('Este teste já está em execução.')
    const test = this.store.test(id)
    const { testBrowser, testWindow } = this.store.settings()
    const controller = new AbortController()
    this.tests.set(id, { controller, step: 0 })
    this.emitProgress()
    try {
      const viewport = test.viewport ?? this.embedded.viewport
      return await work(test, { browser: testBrowser, viewport, visible: testWindow, position: null }, controller)
    } finally {
      this.tests.delete(id)
      this.emitProgress()
    }
  }

  private emitProgress(): void {
    this.emit('testProgress', [...this.tests].map(([testId, { step }]) => ({ testId, step })))
  }

  stopTest(id: number): void {
    this.tests.get(id)?.controller.abort(new Cancelled())
  }

  runTest(id: number): Promise<TestCase> {
    return this.withTest(id, async (test, target, controller) => {
      const started = Date.now()
      const { failedStep, message } = await this.withBrowser(target, controller, (port) =>
        new Driver(port).runAll(test.steps, controller.signal, (step) => {
          this.tests.get(id)!.step = step
          this.emitProgress()
        }),
      )
      if (controller.signal.aborted) throw new Error(abortMessage(controller.signal))
      const run = {
        startedAt: new Date(started).toISOString(),
        durationMs: Date.now() - started,
        ok: failedStep === null,
        failedStep,
        message,
        browser: target.browser,
      }
      this.store.addRun({
        kind: 'teste',
        title: test.name,
        startedAt: run.startedAt,
        durationMs: run.durationMs,
        ok: run.ok,
        message,
        connector: null,
        model: null,
        costUsd: null,
        browser: target.browser,
        actions: test.steps
          .slice(0, failedStep === null ? undefined : failedStep + 1)
          .map((step, index) => ({ text: describeStep(step), ok: index !== failedStep })),
      })
      return this.store.updateTest(id, { lastRun: run })
    })
  }

  /** Reproduz o teste até o ponto da falha e pergunta à IA qual elemento substitui o antigo. */
  proposeRepair(id: number): Promise<Repair> {
    return this.withTest(id, async (test, target, controller) => {
      const { signal } = controller
      const { failedStep, page } = await this.withBrowser(target, controller, async (port) => {
        const driver = new Driver(port)
        const result = await driver.runAll(test.steps, signal)
        if (signal.aborted) throw new Error(abortMessage(signal))
        return { ...result, page: await driver.snapshot() }
      })
      if (failedStep === null) throw new Error('O teste passou agora. Não há o que corrigir.')
      const step = test.steps[failedStep]!
      if (!('target' in step)) throw new Error('A falha não é de elemento: o comportamento do sistema mudou ou há um defeito.')
      const { connector, model } = this.model()
      const prompt = buildRepairPrompt(describeStep(step), step.target, page, this.store.settings().mask)
      const answer = await connector.ask(prompt, model, signal)
      const match = /"ref"\s*:\s*(\d+)/.exec(answer.text)
      const element = match && page.elements[Number(match[1])]
      if (!element) throw new Error('A IA não encontrou um elemento equivalente. Pode ser um defeito no sistema.')
      return { stepIndex: failedStep, target: { label: element.label, selectors: element.selectors } }
    })
  }

  applyRepair(id: number, { stepIndex, target }: Repair): TestCase {
    const { steps } = this.store.test(id)
    const step = steps[stepIndex]
    if (!step || !('target' in step)) throw new Error('Este passo não pode ser corrigido.')
    return this.store.updateTest(id, { steps: steps.with(stepIndex, { ...step, target }), lastRun: null })
  }

  // ---- Agentes ----

  startAgent({ goal, mode, browser, viewport, showWindow }: AgentOptions, position: Position | null): number {
    if (this.sessions.filter(({ state }) => state.running).length >= MAX_AGENTS) {
      throw new Error(`O limite é de ${MAX_AGENTS} agentes ao mesmo tempo. Espere um terminar.`)
    }
    if (browser === 'embutido' && this.embeddedBusy) {
      throw new Error('O navegador embutido já está em uso. Escolha outro navegador para este agente.')
    }
    const session: Session = {
      controller: new AbortController(),
      inbox: [],
      state: {
        id: this.nextId++,
        goal,
        mode,
        browser,
        connector: this.store.settings().connector,
        viewport: viewport ?? this.embedded.viewport,
        running: true,
        entries: [],
        testId: null,
      },
    }
    this.sessions.push(session)
    this.add(session, 'pedido', goal)
    void this.runAgent(session, { browser, viewport: session.state.viewport, visible: showWindow, position })
    return session.state.id
  }

  private session(id: number): Session {
    const session = this.sessions.find(({ state }) => state.id === id)
    if (!session) throw new Error('Este agente não existe mais.')
    return session
  }

  stopAgent(id: number): void {
    this.session(id).controller.abort(new Cancelled())
  }

  instruct(id: number, text: string): void {
    const session = this.session(id)
    if (!session.state.running) throw new Error('Este agente já terminou. Inicie outro.')
    session.inbox.push(text)
    this.add(session, 'pedido', text)
  }

  remove(id: number): void {
    if (this.session(id).state.running) throw new Error('Interrompa o agente antes de remover.')
    this.sessions = this.sessions.filter(({ state }) => state.id !== id)
    this.emit('agents', this.agents)
  }

  private async runAgent(session: Session, target: Target): Promise<void> {
    const { signal } = session.controller
    const { goal, mode } = session.state
    const { connector, model } = this.model()
    const started = Date.now()
    const actions: Context['actions'] = []
    let cost: number | null = null
    let failure: string | null = null
    try {
      await this.withBrowser(target, session.controller, async (port) => {
        const steps: Step[] = []
        const ask = async (prompt: string): Promise<Answer> => {
          const answer = await connector.ask(prompt, model, signal)
          if (answer.costUsd !== null) cost = (cost ?? 0) + answer.costUsd
          return answer
        }
        const driver = new Driver(port)
        const named = await this.loop({ session, port, driver, signal, ask, steps, actions, history: [] })
        if (mode !== 'tarefa') this.saveSteps(session, steps, target.viewport, named)
      })
      this.add(session, 'fim', 'Concluído.')
    } catch (error) {
      failure = signal.aborted ? abortMessage(signal) : (error as Error).message
      this.add(session, 'erro', failure)
    } finally {
      this.patch(session, { running: false })
      this.store.addRun({
        kind: 'agente',
        title: goal.slice(0, 200),
        startedAt: new Date(started).toISOString(),
        durationMs: Date.now() - started,
        ok: failure === null,
        message: failure,
        connector: connector.name,
        model: model || null,
        costUsd: cost,
        browser: target.browser,
        actions,
      })
    }
  }

  private async loop(context: Context): Promise<AgentTurn['test']> {
    const { session, port, driver, signal, history } = context
    const { goal, mode } = session.state
    const allowed = new Set([...port.hosts, ...hostsIn(goal)])
    let badAnswers = 0
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      if (signal.aborted) throw new Cancelled()
      const page = await driver.snapshot()
      this.showPreview(session, port)
      for (const text of session.inbox.splice(0)) {
        history.push(`Nova orientação do usuário, que vale mais que o pedido inicial: ${text}`)
        hostsIn(text).forEach((host) => allowed.add(host))
      }
      const prompt = buildAgentPrompt({
        mode,
        goal,
        base: TESTING_KNOWLEDGE,
        knowledge: selectKnowledge(this.store.knowledge(), goal),
        history,
        page,
        failures: port.failures().slice(-15),
        consoleErrors: port.consoleErrors(),
        turnsLeft: MAX_TURNS - turn,
        mask: this.store.settings().mask,
      })
      let plan: AgentTurn
      try {
        plan = parseTurn((await context.ask(prompt)).text)
      } catch (error) {
        const reason = (error as Error).message
        if (signal.aborted || !reason.startsWith('resposta') || ++badAnswers > 2) throw error
        history.push(`Sua última resposta foi recusada: ${reason}.`)
        continue
      }
      if (plan.message) {
        this.add(session, 'mensagem', plan.message)
        history.push(`Você: ${plan.message}`)
      }
      const failed = await this.act(context, plan.actions, page, allowed)
      for (const bug of plan.bugs) await this.reportBug(context, bug, bug.requestId)
      if (plan.done && !failed && session.inbox.length === 0) return plan.test
    }
    throw new Error(`O agente não concluiu em ${MAX_TURNS} rodadas. Divida o pedido em partes menores.`)
  }

  /** Executa as ações de uma rodada. Devolve true quando alguma falhou. */
  private async act(context: Context, raws: unknown[], page: PageSnapshot, allowed: Set<string>): Promise<boolean> {
    const { session, port, driver, signal, steps, actions, history } = context
    for (const raw of raws) {
      let label = 'Ação inválida'
      const entry = this.add(session, 'acao', label, 'andamento')
      try {
        const step = toStep(raw, page.elements)
        label = describeStep(step)
        this.update(session, entry, { text: label })
        checkHost(step, port, allowed)
        await driver.perform(step, signal)
        steps.push(step)
        actions.push({ text: label, ok: true })
        history.push(`Feito: ${label}`)
        this.update(session, entry, { outcome: 'ok' })
        this.showPreview(session, port)
      } catch (error) {
        const detail = signal.aborted ? abortMessage(signal) : (error as Error).message
        this.update(session, entry, { outcome: 'falhou', detail })
        if (signal.aborted) throw error
        actions.push({ text: label, ok: false })
        history.push(`Falhou: ${label}. ${detail}`)
        return true
      }
    }
    return false
  }

  private saveSteps(session: Session, steps: Step[], viewport: Viewport, named: AgentTurn['test']): void {
    const { goal, mode } = session.state
    const first = steps.findIndex((step) => step.action === 'abrir')
    // Sem um endereço inicial o teste dependeria da página em que o usuário estava.
    const useful = first < 0 ? [] : steps.slice(first)
    if (useful.length < 2) throw new Error('Nenhum teste foi salvo: o agente não percorreu um caminho completo.')
    if (mode === 'teste' && !useful.some((step) => CHECKS.test(step.action))) {
      throw new Error('Nenhum teste foi salvo: o agente não verificou nenhum resultado.')
    }
    const test = this.store.addTest({
      feature: named?.feature || 'Sem funcionalidade definida',
      name: named?.name || goal.slice(0, 100),
      steps: useful,
      viewport,
    })
    this.patch(session, { testId: test.id })
    this.add(session, 'mensagem', `Teste ${test.id} salvo: ${test.name}`)
  }

  private async reportBug({ session, port, history }: Context, text: BugText, requestId: number | null): Promise<void> {
    if (history.includes(`Defeito relatado: ${text.title}`)) return
    const known = requestId !== null && port.detail(requestId) ? requestId : undefined
    const { title, description, severity } = text
    const bug = this.store.addBug(await port.draft(title, known), { title, description, severity })
    history.push(`Defeito relatado: ${title}`)
    this.add(session, 'mensagem', `Bug ${bug.id} criado: ${bug.title}`)
  }

  /** O embutido já aparece ao vivo. Os externos mandam uma imagem a cada mudança. */
  private showPreview({ state }: Session, port: BrowserPort): void {
    if (state.browser === 'embutido') return
    port.preview().then(
      (dataUrl) => this.emit('preview', { agentId: state.id, dataUrl }),
      () => {}, // A página pode navegar ou fechar durante a captura.
    )
  }

  private patch(session: Session, patch: Partial<AgentState>): void {
    session.state = { ...session.state, ...patch }
    this.emit('agents', this.agents)
  }

  private add(session: Session, kind: AgentEntry['kind'], text: string, outcome: AgentEntry['outcome'] = null): number {
    const id = this.nextId++
    this.patch(session, { entries: [...session.state.entries, { id, kind, text, outcome, detail: null }] })
    return id
  }

  private update(session: Session, id: number, patch: Partial<AgentEntry>): void {
    this.patch(session, {
      entries: session.state.entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    })
  }
}

function hostsIn(text: string): string[] {
  return [...text.matchAll(/(?:https?:\/\/)?(?:localhost|[\w-]+(?:\.[\w-]+)+)(?::\d+)?/gi)].flatMap(([url]) => {
    const full = /^https?:/i.test(url) ? url : `http://${url}`
    return URL.canParse(full) ? [new URL(full).host] : []
  })
}

/** O agente só age nos servidores do sistema testado: os do pedido, o da página aberta e as APIs dela. */
function checkHost(step: Step, port: BrowserPort, allowed: Set<string>): void {
  if (step.action !== 'abrir' && step.action !== 'requisicao') return
  const { host } = new URL(step.url, port.url || undefined)
  // APIs chamadas pela página entram na lista conforme aparecem.
  if (step.action === 'requisicao') port.hosts.forEach((item) => allowed.add(item))
  if (!allowed.has(host)) throw new Error(`${host} está fora do sistema testado. Inclua o endereço no pedido para liberar.`)
}
