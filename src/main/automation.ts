import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { maskText } from '../shared/mask'
import { TESTING_KNOWLEDGE, selectKnowledge } from '../shared/knowledge'
import { checkExamples, redact, resolveSteps, type Examples, withExamples } from '../shared/data'
import { checkSteps } from '../shared/editing'
import { inEnvironment } from '../shared/environments'
import { describeStep, isCheck, type Step, type TestCase } from '../shared/steps'
import { MAX_PARALLEL, type BatchProgress, type BatchResult } from '../shared/schedule'
import type { BrowserId } from '../shared/browsers'
import type { AgentEntry, AgentOptions, AgentState, BugText, Events, Rect, Repair, Run, Viewport } from '../shared/types'
import type { Answer, Connector } from './agents/connectors'
import { buildAgentPrompt, buildRepairPrompt, describeFailures, describePage, parseTurn, toStep, type AgentTurn } from './agents/protocol'
import type { SiteBrowser } from './browsers/embedded'
import { ExternalBrowser, hasVideoRecorder } from './browsers/external'
import type { BrowserPort } from './browsers/port'
import { Cancelled, Driver, type PageSnapshot } from './driver'
import type { Store } from './store'

const MAX_TURNS = 25
/** Cada navegador externo consome algumas centenas de MB de memória. */
const MAX_AGENTS = 6

type Emit = <K extends 'agents' | 'preview' | 'testProgress' | 'batch'>(event: K, payload: Events[K]) => void
type AskModel = { connector: Connector; model: string }
type Position = Pick<Rect, 'x' | 'y'>

interface Target {
  browser: BrowserId
  viewport: Viewport
  visible: boolean
  position: Position | null
  /** Leva ao navegador externo o login feito no embutido. */
  login: boolean
  /** Pasta para o vídeo, quando a execução é gravada. */
  videoDir?: string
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
  steps: Step[]
  actions: { text: string; ok: boolean }[]
  history: string[]
}

/** Um navegador nas mãos do agente da IDE. As respostas são texto, prontas para ele ler. */
export interface IdeAgent {
  read(): Promise<string>
  act(actions: unknown[]): Promise<string>
  /** Devolve o número do bug, ou null quando ele já tinha sido relatado. */
  report(bug: BugText, requestId: number | null): Promise<number | null>
  save(named: { feature: string; name: string }): TestCase
  /** Fecha o navegador e espera ele ficar livre. */
  finish(): Promise<void>
}

const abortMessage = (signal: AbortSignal): string => (signal.reason as Error).message

/** Coordena agentes e testes. Os navegadores externos rodam em paralelo; o embutido atende um por vez. */
export class Automation {
  private sessions: Session[] = []
  private tests = new Map<number, { controller: AbortController; step: number; example: number; slot: number }>()
  private embeddedBusy = false
  private batch: { queue: number[]; running: Set<number>; progress: BatchProgress } | null = null
  private nextId = 1

  constructor(
    private embedded: SiteBrowser,
    private store: Store,
    private emit: Emit,
    private model: () => AskModel,
    /** Canto da janela de cada teste simultâneo, para uma não cobrir a outra. */
    private place: (slot: number) => Position | null = () => null,
  ) {}

  get agents(): AgentState[] {
    return this.sessions.map(({ state }) => state)
  }

  stopAll(): void {
    for (const { controller } of [...this.sessions, ...this.tests.values()]) controller.abort(new Cancelled())
  }

  /** Reserva o navegador embutido, que atende um trabalho por vez, e devolve como liberar. */
  holdEmbedded(): () => void {
    if (this.embeddedBusy) throw new Error('O navegador embutido já está em uso. Escolha outro navegador ou espere terminar.')
    this.embeddedBusy = true
    return () => (this.embeddedBusy = false)
  }

  /** Abre o navegador escolhido, entrega ao trabalho e fecha no fim. */
  private async withBrowser<T>(
    { browser, viewport, visible, position, login, videoDir }: Target,
    controller: AbortController,
    work: (port: BrowserPort) => Promise<T>,
  ): Promise<T> {
    if (browser === 'embutido') {
      const release = this.holdEmbedded()
      try {
        return await this.embedded.automate(viewport, () => work(this.embedded))
      } finally {
        release()
      }
    }
    const session = login ? await this.embedded.login() : null
    const external = await ExternalBrowser.launch({ id: browser, viewport, visible, position, login: session, videoDir: videoDir ?? null })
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

  /** `rounds` são os passos com os dados no lugar, um por linha de exemplo. Reserva o teste, para que ele não rode nem seja corrigido duas vezes ao mesmo tempo. */
  private async withTest<T>(id: number, work: (test: TestCase, rounds: Step[][], target: Target, controller: AbortController) => Promise<T>): Promise<T> {
    if (this.tests.has(id)) throw new Error('Este teste já está em execução.')
    const saved = this.store.test(id)
    const { testBrowser, testWindow, testLogin, environments, environment } = this.store.settings()
    const test = { ...saved, steps: inEnvironment(saved.steps, environments, environment) }
    const rounds = resolveSteps(test, environments, environment)
    const controller = new AbortController()
    const taken = [...this.tests.values()].map((item) => item.slot)
    const slot = [...taken, 0].map((_, index) => index).find((index) => !taken.includes(index))!
    this.tests.set(id, { controller, step: 0, example: 0, slot })
    this.emitProgress()
    try {
      const viewport = test.viewport ?? this.embedded.viewport
      return await work(test, rounds, { browser: testBrowser, viewport, visible: testWindow, position: this.place(slot), login: testLogin }, controller)
    } finally {
      this.tests.delete(id)
      this.emitProgress()
    }
  }

  private emitProgress(): void {
    this.emit('testProgress', [...this.tests].map(([testId, { step, example }]) => ({ testId, step, example })))
  }

  stopTest(id: number): void {
    this.tests.get(id)?.controller.abort(new Cancelled())
  }

  /** Encerra a execução em grupo: os testes em andamento param e os que faltam não começam. */
  stopTests(): void {
    if (!this.batch) return
    this.batch.queue.length = 0
    for (const id of this.batch.running) this.stopTest(id)
  }

  /** Executa vários testes. Navegador ausente ou interrupção do usuário param o que resta da fila. */
  async runTests(tests: Pick<TestCase, 'id'>[]): Promise<BatchResult> {
    if (this.batch) throw new Error('Já existe uma execução em grupo. Espere terminar.')
    const result: BatchResult = { passed: 0, failed: [] }
    const queue = tests.map(({ id }) => id)
    const running = new Set<number>()
    const batch = { queue, running, progress: { total: queue.length, done: 0, failed: 0 } }
    this.batch = batch
    const advance = (done: number) => {
      batch.progress = { ...batch.progress, done: batch.progress.done + done, failed: result.failed.length }
      this.emit('batch', batch.progress)
    }
    advance(0)
    const work = async () => {
      for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
        // Pode ter sido excluído ou iniciado à parte enquanto a fila andava.
        if (this.tests.has(id) || !this.store.tests().some((test) => test.id === id)) {
          advance(1)
          continue
        }
        running.add(id)
        try {
          const { name, lastRun } = await this.runTest(id)
          if (lastRun?.ok) result.passed++
          else result.failed.push(name)
          advance(1)
        } catch (error) {
          queue.length = 0
          throw error
        } finally {
          running.delete(id)
        }
      }
    }
    try {
      const { testBrowser, testParallel } = this.store.settings()
      const workers = testBrowser === 'embutido' ? 1 : Math.min(MAX_PARALLEL, Math.max(1, Math.round(testParallel) || 1))
      // Espera todos, mesmo com erro: a próxima execução em grupo só começa com os navegadores livres.
      const ended = await Promise.allSettled(Array.from({ length: workers }, work))
      const failure = ended.find((item) => item.status === 'rejected')
      if (failure) throw failure.reason
      return result
    } finally {
      this.batch = null
      this.emit('batch', null)
    }
  }

  updateSteps(id: number, steps: Step[], examples: Examples | null): TestCase {
    if (this.tests.has(id)) throw new Error('Este teste está em execução. Espere terminar para editar.')
    const checked = checkSteps(steps)
    return this.store.updateTest(id, { steps: checked, examples: examples && checkExamples(examples, checked), lastRun: null })
  }

  async runTest(id: number): Promise<TestCase> {
    const { testBrowser, testVideo } = this.store.settings()
    const videoDir = testVideo && testBrowser !== 'embutido' && hasVideoRecorder() ? mkdtempSync(join(tmpdir(), 'sentinelqa-video-')) : undefined
    try {
      return await this.recordRun(id, videoDir)
    } finally {
      // Só o vídeo da falha foi copiado; o resto não fica no computador.
      try {
        if (videoDir) rmSync(videoDir, { recursive: true, force: true, maxRetries: 3 })
      } catch {
        // Um arquivo ainda preso na pasta temporária não muda o resultado do teste.
      }
    }
  }

  private recordRun(id: number, videoDir: string | undefined): Promise<TestCase> {
    return this.withTest(id, async (test, rounds, target, controller) => {
      const { environments, environment } = this.store.settings()
      const started = Date.now()
      let video: string | null = null
      const failures: { example: number; failedStep: number; message: string; url: string; image: Buffer | null }[] = []
      for (const [example, steps] of rounds.entries()) {
        // Cada linha começa em um navegador novo: uma não herda a sessão da outra.
        const film = await this.withBrowser({ ...target, ...(videoDir ? { videoDir } : {}) }, controller, async (port) => {
          const { failedStep, message } = await new Driver(port).runAll(steps, controller.signal, (step) => {
            Object.assign(this.tests.get(id)!, { step, example })
            this.emitProgress()
          })
          if (failedStep === null || controller.signal.aborted) return null
          // Sem a imagem, o resultado continua valendo.
          failures.push({ example, failedStep, message: message ?? 'Falhou.', url: port.url, image: await port.screenshot().catch(() => null) })
          return port instanceof ExternalBrowser ? port.video : null
        })
        // O arquivo só fica completo depois que o navegador fecha.
        video ??= (await film?.path().catch(() => null)) ?? null
        if (controller.signal.aborted) throw new Error(abortMessage(controller.signal))
      }
      const first = failures[0]
      const failedStep = first?.failedStep ?? null
      const data = environments.find(({ name }) => name === environment)?.data ?? []
      const detail = first && redact(first.message, test, data)
      const message = !first ? null : test.examples ? `${failures.length} de ${rounds.length} exemplos falharam. Exemplo ${first.example + 1}: ${detail}` : detail!
      const run = {
        startedAt: new Date(started).toISOString(),
        durationMs: Date.now() - started,
        ok: failedStep === null,
        failedStep,
        message,
        browser: target.browser,
        environment,
        ...(test.examples ? { failedExamples: failures.map(({ example }) => example) } : {}),
        ...(first ? { failedPage: { url: redact(first.url, test, data), viewport: target.viewport } } : {}),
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
        testId: id,
        environment,
        actions: test.steps
          .slice(0, failedStep === null ? undefined : failedStep + 1)
          .map((step, index) => ({ text: redact(describeStep(step), test, data), ok: index !== failedStep })),
      })
      return this.store.updateTest(id, { lastRun: run }, first?.image, video)
    })
  }

  /** Reproduz o teste até o ponto da falha e pergunta à IA qual elemento substitui o antigo. */
  proposeRepair(id: number): Promise<Repair> {
    return this.withTest(id, async (test, rounds, target, controller) => {
      const { signal } = controller
      const steps = rounds[test.lastRun?.failedExamples?.[0] ?? 0] ?? rounds[0]!
      const { failedStep, page } = await this.withBrowser(target, controller, async (port) => {
        const driver = new Driver(port)
        const result = await driver.runAll(steps, signal)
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

  private open({ goal, mode, browser, viewport }: Pick<AgentOptions, 'goal' | 'mode' | 'browser' | 'viewport'>, connector: AgentState['connector']): Session {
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
        connector,
        viewport: viewport ?? this.embedded.viewport,
        running: true,
        entries: [],
        testId: null,
      },
    }
    this.sessions.push(session)
    this.add(session, 'pedido', goal)
    return session
  }

  startAgent(options: AgentOptions, position: Position | null): number {
    const session = this.open(options, this.store.settings().connector)
    const { connector, model } = this.model()
    let cost: number | null = null
    const ask = async (prompt: string): Promise<Answer> => {
      const answer = await connector.ask(prompt, model, session.controller.signal)
      if (answer.costUsd !== null) cost = (cost ?? 0) + answer.costUsd
      return answer
    }
    const target = { browser: options.browser, viewport: session.state.viewport, visible: options.showWindow, position, login: options.useLogin }
    void this.run(session, target, () => ({ connector: connector.name, model: model || null, costUsd: cost }), async (context) => {
      const named = await this.loop(context, ask)
      if (options.mode !== 'tarefa') this.saveSteps(context, target.viewport, named, options.mode === 'teste')
    })
    return session.state.id
  }

  /** Abre um navegador para o agente da IDE. Ele aparece entre os agentes e pode ser interrompido como os outros. */
  startIde(
    { goal, browser, viewport, showWindow, useLogin }: Pick<AgentOptions, 'goal' | 'browser' | 'viewport' | 'showWindow' | 'useLogin'>,
    position: Position | null,
    url: string,
  ): Promise<IdeAgent> {
    const session = this.open({ goal, mode: 'tarefa', browser, viewport }, 'ide')
    const { signal } = session.controller
    const target = { browser, viewport: session.state.viewport, visible: showWindow, position, login: useLogin }
    return new Promise((resolve, reject) => {
      const ended: Promise<void> = this.run(session, target, () => ({ connector: 'IDE', model: null, costUsd: null }), (context) =>
        new Promise<void>((finish) => {
          signal.addEventListener('abort', () => finish())
          resolve(this.ideAgent(context, new Set([new URL(url).host]), () => {
            finish()
            return ended
          }))
        }).then(() => {
          if (signal.aborted) throw new Error(abortMessage(signal))
        }),
      )
      // Só tem efeito quando o navegador nem chegou a abrir.
      void ended.then(() => reject(new Error(session.state.entries.at(-1)?.text)))
    })
  }

  private ideAgent(context: Context, allowed: Set<string>, finish: () => Promise<void>): IdeAgent {
    const { session, port, driver, signal, history } = context
    const clean = (text: string) => (this.store.settings().mask ? maskText(text) : text)
    let page: PageSnapshot = { url: '', title: '', text: '', elements: [] }
    const check = () => {
      if (signal.aborted) throw new Error(`${abortMessage(signal)} Pergunte ao usuário antes de abrir outro navegador.`)
      if (!session.state.running) throw new Error('Este navegador já foi encerrado.')
    }
    const read = async (): Promise<string> => {
      check()
      page = await driver.snapshot()
      this.showPreview(session, port)
      const notes = session.inbox.splice(0).map((text) => `O usuário orienta: ${text}`)
      const failures = describeFailures(port.failures().slice(-15), port.consoleErrors())
      return [...notes, clean(`${describePage(page)}\n\nFalhas observadas:\n${failures}`)].join('\n\n')
    }
    return {
      read,
      act: async (actions) => {
        check()
        const before = history.length
        await this.act(context, actions, page, allowed)
        return `${clean(history.slice(before).join('\n'))}\n\n${await read()}`
      },
      report: async (bug, requestId) => {
        check()
        return this.reportBug(context, bug, requestId)
      },
      save: (named) => {
        check()
        return this.saveSteps(context, session.state.viewport, named, true)
      },
      finish,
    }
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

  private async run(
    session: Session,
    target: Target,
    source: () => Pick<Run, 'connector' | 'model' | 'costUsd'>,
    work: (context: Context) => Promise<void>,
  ): Promise<void> {
    const { signal } = session.controller
    const { goal } = session.state
    const started = Date.now()
    const actions: Context['actions'] = []
    let failure: string | null = null
    try {
      await this.withBrowser(target, session.controller, (port) =>
        work({ session, port, driver: new Driver(port), signal, steps: [], actions, history: [] }),
      )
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
        ...source(),
        browser: target.browser,
        actions,
      })
    }
  }

  private async loop(context: Context, ask: (prompt: string) => Promise<Answer>): Promise<AgentTurn['test']> {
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
        plan = parseTurn((await ask(prompt)).text)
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

  private saveSteps({ session, steps }: Context, viewport: Viewport, named: AgentTurn['test'], needsCheck: boolean): TestCase {
    const { goal } = session.state
    const first = steps.findIndex((step) => step.action === 'abrir')
    // Sem um endereço inicial o teste dependeria da página em que o usuário estava.
    const useful = first < 0 ? [] : steps.slice(first)
    if (useful.length < 2) throw new Error('Nenhum teste foi salvo: o agente não percorreu um caminho completo.')
    if (needsCheck && !useful.some(isCheck)) {
      throw new Error('Nenhum teste foi salvo: o agente não verificou nenhum resultado.')
    }
    let scenario: Pick<TestCase, 'steps' | 'examples'> = { steps: useful }
    let note = ''
    if (named?.examples) {
      try {
        scenario = withExamples(useful, named.examples)
        note = ` O agente percorreu só a primeira das ${named.examples.rows.length} linhas de exemplo. Execute o teste para conferir as outras.`
      } catch (error) {
        // O caminho percorrido vale mesmo quando a tabela não combina com ele.
        note = ` A tabela de exemplos ficou de fora: ${(error as Error).message}`
      }
    }
    const test = this.store.addTest({
      feature: named?.feature || 'Sem funcionalidade definida',
      name: named?.name || goal.slice(0, 100),
      ...scenario,
      viewport,
    })
    this.patch(session, { testId: test.id })
    this.add(session, 'mensagem', `Teste ${test.id} salvo: ${test.name}.${note}`)
    return test
  }

  private async reportBug({ session, port, history }: Context, text: BugText, requestId: number | null): Promise<number | null> {
    if (history.includes(`Defeito relatado: ${text.title}`)) return null
    const known = requestId !== null && port.detail(requestId) ? requestId : undefined
    const { title, description, severity } = text
    const bug = this.store.addBug(await port.draft(title, known), { title, description, severity })
    history.push(`Defeito relatado: ${title}`)
    this.add(session, 'mensagem', `Bug ${bug.id} criado: ${bug.title}`)
    return bug.id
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
