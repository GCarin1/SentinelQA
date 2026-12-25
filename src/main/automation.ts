import type { MeasuredTime } from '../shared/page-time'
import { createHash, randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanApp } from '../shared/app-bug'
import { titleValues } from '../shared/bug-place'
import { missingSections, reportRule, titleStart, withStart } from '../shared/bug-template'
import { MASK, maskBody, maskText } from '../shared/mask'
import { addUse, estimateTokens, limitFor, type ContextUse, type TokenUse, type Item } from '../shared/budget'
import { TESTING_KNOWLEDGE } from '../shared/knowledge'
import { allData, checkExamples, checkCells, dataIn, type Datum, redact, resolveSteps, secretCleaner, type Examples, withExamples } from '../shared/data'
import { addCovers, matchRules } from '../shared/coverage'
import type { LessonText } from '../shared/lessons'
import type { DoubtText } from '../shared/doubts'
import { checkDrags, checkLeaf, checkSteps } from '../shared/editing'
import { inEnvironment, waitsIn } from '../shared/environments'
import { networkIn } from '../shared/condition'
import { passedOnRetry } from '../shared/history'
import { MAX_RETRIES, type NetworkCondition } from '../shared/preferences'
import { callMethod, checkMethodName, createMethod, editedMethod, equivalent, expandSteps, expandStep, isAppTest, openMethods, reuseMethods, sameStep, type Method } from '../shared/methods'
import { parseFolder, parseTags } from '../shared/tags'
import { pathItem, hasPassword, openedHost, pickPath, relatedPaths, samePathSoFar, savedPassword, savedPaths, type SavedPath } from '../shared/reuse'
import { SiteScreens } from './site-screens'
import type { TestForm } from '../shared/types'
import { withoutDocuments } from '../shared/documents'
import { startsClean } from '../shared/session'
import { findsProblems, appOf, describeStep, gherkinLines, isAppStep, worksInApp, isCheck, type LeafStep, type FailurePoint, type Step, type Target as StepTarget, type TestCase, type TestRun } from '../shared/steps'
import { isPackage } from '../shared/android'
import { AppDriver } from './android/driver'
import type { AppShot } from './android/report'
import { agentPhone, type AgentDriver, type AgentPort } from './android/agent'
import { PhoneUnavailable, type Android } from './android'
import { checkAccepted, localDay, mergeProblems, sameAccepted, spotsOf, type Accepted, type Problem, type ProblemKind } from '../shared/problems'
import { safeUrl } from '../shared/security-rules'
import { percentText } from '../shared/visual'
import { parseExplanation, type SeenAtFailure } from '../shared/failure'
import { buildFailurePrompt } from './agents/failure'
import { BROWSER_LABEL, keepsProfile } from '../shared/browsers'
import { MAX_PARALLEL, type BatchProgress, type BatchResult } from '../shared/schedule'
import { isOpenBrowser, OPEN_BASE, type BrowserId } from '../shared/browsers'
import { AGENT_TURNS, type AiChoice, type AgentEntry, AgentOptions, AgentState, BugText, type DebugResult, Events, Rect, Repair, Run, type Settings, Viewport } from '../shared/types'
import { spentOn, type Answer, type Connector } from './agents/connectors'
import { aboutLogin, asksPassword, asksTeam, finish, focusText, isLogin, isLogout, Progress, screenOf, SCREENS, signatureOf, STOP_AFTER, testsLogin, usesPassword, type Entry, type Planned } from './agents/focus'
import { defectPlace, buildAgentPrompt, buildRepairPrompt, describeFailures, describePage, parseTurn, toStep, type PromptInput, type AgentScenario, type AgentTurn, type MethodProposal, type TeamPart } from './agents/protocol'
import type { SiteBrowser } from './browsers/embedded'
import type { OpenBrowsers } from './browsers/open'
import { ExternalBrowser, hasVideoRecorder, listBrowsers } from './browsers/external'
import type { ProfileFolders } from './browsers/profiles'
import { normalizeUrl, requestUrl, type BrowserPort } from './browsers/port'
import { compareShots } from './browsers/image'
import { Cancelled, Driver, NeedsPerson, type StepRunner, type Waits, type PageElement, type PageSnapshot, type ScreenStep } from './driver'
import { Limiter, LimitRefusal } from './agent-limiter'
import { limitsText } from '../shared/agent-limits'
import { Spending } from './spending'
import { confirmReady } from './agents/task-ai'
import { taskAi, type AiTask } from '../shared/task-models'
import { checkSpendLimits, isOver, pauseText, stoppedText, usd, type SpendChoice, type SpendGauge, type SpendKind } from '../shared/spending'
import type { PendingScreen, Store } from './store'

/** Pausa entre os passos de um teste que a pessoa está vendo. */
const WATCH_PAUSE = 600
/** Cada navegador externo consome algumas centenas de MB de memória. */
const MAX_AGENTS = 10
/** Intervalo entre as imagens de cada agente na tela. */
const PREVIEW_EVERY = 1_500
const WORK_NAME: Record<AgentOptions['mode'], string> = { teste: 'Criação de testes', explorar: 'Exploração', tarefa: 'Tarefa' }

type Emit = <K extends 'agents' | 'preview' | 'testProgress' | 'batch' | 'debug'>(event: K, payload: Events[K]) => void
/** Quanto o motor espera em um teste, em ms, com o que o ambiente troca. */
const waitsOf = (settings: Settings): Waits => {
  const { stepWait, pageWait } = waitsIn(settings)
  return { step: stepWait * 1000, page: pageWait * 1000 }
}

type AskModel = { connector: Connector; model: string }
type Position = Pick<Rect, 'x' | 'y'>

interface Target {
  browser: BrowserId
  viewport: Viewport
  visible: boolean
  position: Position | null
  /** Leva ao navegador externo o login feito no embutido. */
  login: boolean
  /** Usa o perfil do SentinelQA no navegador instalado, que guarda o login. */
  profile?: boolean
  /** Começa sem o login de ninguém, mesmo no embutido. */
  clean?: boolean
  /** Aplicativo do celular, no lugar de um navegador. */
  app?: AgentOptions['app']
  /** Pasta para o vídeo, quando a execução é gravada. */
  videoDir?: string
  /** Rede simulada na execução de um teste. */
  network?: NetworkCondition
}

/** O que uma tentativa de executar o teste deixou. */
/** O que ajuda a entender a falha: as chamadas e os erros deste teste e o começo do texto da página. */
async function seenIn(driver: Driver, port: BrowserPort, since: string, before: Set<string>): Promise<SeenAtFailure> {
  const page = await driver.snapshot().catch(() => null)
  return {
    calls: port.failures().filter(({ startedAt }) => startedAt >= since).slice(-10)
      .map(({ method, url, status, error, simulated, responseBody }) => `${method} ${safeUrl(url).slice(0, 300)} -> ${status ?? error}${simulated ? ' (simulada)' : ''}${responseBody ? `: ${(maskBody(responseBody) ?? '').replace(/\s+/g, ' ').slice(0, 200)}` : ''}`),
    errors: port.consoleErrors().filter((text) => !before.has(text)).slice(-5).map((text) => text.slice(0, 250)),
    text: (page?.text ?? '').replace(/\s+/g, ' ').slice(0, 1_500),
  }
}

interface Attempt {
  failures: { example: number; failedStep: number; message: string; url: string; image: Buffer | null; shot?: AppShot; seen?: SeenAtFailure }[]
  screens: PendingScreen[]
  found: Problem[][]
  checked: Map<number, { kind: ProblemKind; url: string; base?: string }>
  times: MeasuredTime[]
  video: string | null
  /** Repetir daria no mesmo: falta aprovar uma tela ou informar um valor. */
  final: boolean
}

/** Teste com os métodos abertos. `from` diz de que passo do teste salvo veio cada um. */
interface Expanded extends TestCase {
  steps: LeafStep[]
  saved: TestCase
  from: { step: number; part?: number }[]
}

interface Session {
  /** Identifica esta execução entre as de todos os dias. */
  run: string
  state: AgentState
  controller: AbortController
  /** Orientações do usuário ainda não entregues à IA. */
  inbox: string[]
  /** Termina a espera pela pessoa. */
  resume: (() => void) | null
  /** Conexão que o agente paga. Null quando quem conduz é a IDE. */
  connector: Pick<Connector, 'id' | 'name'> | null
  /** Tetos que a pessoa dispensou nesta execução. */
  waived: Set<SpendKind>
  /** Grava a execução no histórico, uma vez só. */
  record?: ((failure: string | null) => void) | undefined
  /** A pessoa preferiu parar no teto. */
  stopped: boolean
  /** Null enquanto o navegador ou o celular abre. */
  limiter: Limiter | null
  /** Ações barradas, pela entrada do registro. */
  refusals: Map<number, { refusal: LimitRefusal; released: boolean }>
  /** O que o aplicativo precisa contar à IA e que não é uma orientação da pessoa. */
  news: string[]
}

/** O que uma rodada de agente precisa ter à mão. */
interface Context {
  session: Session
  limiter: Limiter
  port: AgentPort
  driver: AgentDriver
  signal: AbortSignal
  steps: Step[]
  /** Índice do primeiro passo do cenário atual. */
  start: number
  actions: { text: string; ok: boolean }[]
  history: string[]
  /** Chamadas e mensagens de console que falharam enquanto a pessoa entrava: podem levar dados dela e não são defeito. */
  hidden: Set<number | string>
  /** A tela do aplicativo foi rolada depois do último passo. */
  scrolled: boolean
  plan: Planned[]
  /** Login que o agente já fez, para o aplicativo repetir nos próximos cenários. */
  entry?: Entry | undefined
  /** Login enviado nesta rodada, ainda sem a confirmação da próxima leitura. */
  sent?: Entry | undefined
  /** O cenário atual já está dentro do sistema. */
  entered: boolean
  progress: Progress
}

/** Um navegador nas mãos do agente da IDE. As respostas são texto, prontas para ele ler. */
export interface IdeAgent {
  read(): Promise<string>
  act(actions: unknown[]): Promise<string>
  /** Guarda um aprendizado e devolve o que aconteceu com ele. */
  learn(lesson: LessonText): string
  /** Devolve o número do bug, ou null quando ele já tinha sido relatado. */
  report(bug: BugText, requestId: number | null, place: number | string | null): Promise<number | null>
  save(named: AgentScenario): TestCase
  /** O que a pessoa escreveu e a IDE ainda não leu. */
  notes(): string[]
  /** Fecha o navegador e espera ele ficar livre. */
  finish(): Promise<void>
}

const abortMessage = (signal: AbortSignal): string => (signal.reason as Error).message

/** O teste não pode começar: falta um dado, um fluxo ou o ambiente. */
class NotReady extends Error {}

/** Coordena agentes e testes. Os navegadores externos rodam em paralelo; o embutido atende um por vez. */
export class Automation {
  private sessions: Session[] = []
  private shooting = new Set<number>()
  private tests = new Map<number, { controller: AbortController; name: string; step: number; steps: number; example: number; attempt: number; attempts: number; slot: number; environment: string; network: NetworkCondition }>()
  private embeddedBusy = false
  private batch: { queues: number[][]; running: Set<number>; progress: BatchProgress } | null = null
  private nextId = 1
  readonly spending: Spending

  /** Telas guardadas, de onde vêm os elementos dos testes. */
  readonly screens: SiteScreens

  constructor(
    private embedded: SiteBrowser,
    private store: Store,
    private emit: Emit,
    private model: (choice: AiChoice) => AskModel,
    /** Canto da janela de cada teste simultâneo, para uma não cobrir a outra. */
    private place: (slot: number) => Position | null = () => null,
    private profiles: ProfileFolders | null = null,
    private openBrowsers: Pick<OpenBrowsers, 'work'> | null = null,
    private android: Pick<Android, 'use' | 'free' | 'ready' | 'attend' | 'phone' | 'failure' | 'shoot' | 'reporter' | 'deviceName'> | null = null,
  ) {
    this.screens = new SiteScreens(store, () => this.tests.size > 0)
    this.spending = new Spending(store, () => {
      this.measureAll()
      this.onSpending()
    })
  }

  /** O que um reinício do aplicativo interromperia agora. */
  get busy(): string | null {
    if (this.tests.size) return 'Há testes em execução.'
    if (this.debug) return 'Há um teste em depuração.'
    return this.sessions.some(({ state }) => state.running) ? 'Há um agente em execução.' : null
  }

  /** Há testes rodando ou em depuração. Um agente não impede outro teste de começar. */
  get testing(): boolean {
    return this.tests.size > 0 || this.batch !== null || Boolean(this.debug)
  }

  /** O que impede começar um teste ou um agente agora, como uma troca de branch. */
  blocked: () => string | null = () => null

  private checkFree(): void {
    const reason = this.blocked()
    if (reason) throw new Error(reason)
  }

  /** Avisa que um agente parou à espera da pessoa. */
  onWaiting: (agent: AgentState) => void = () => {}
  /** Um agente terminou sozinho, e não porque a pessoa mandou parar. */
  onEnded: (agent: AgentState) => void = () => {}
  /** O gasto do mês mudou. */
  onSpending: () => void = () => {}

  get agents(): AgentState[] {
    return this.sessions.map(({ state }) => state)
  }

  stopAll(): void {
    for (const { controller } of [...this.sessions, ...this.tests.values()]) controller.abort(new Cancelled())
  }

  /** O aplicativo está fechando: grava no histórico o que ainda estava em andamento, antes de o banco fechar. */
  close(): void {
    this.stopAll()
    for (const { record } of this.sessions) record?.('O aplicativo foi fechado.')
  }

  /** Um teste, um agente ou uma gravação está com o navegador embutido. */
  get embeddedInUse(): boolean {
    return this.embeddedBusy
  }

  /** Reserva o navegador embutido, que atende um trabalho por vez, e devolve como liberar. */
  holdEmbedded(): () => void {
    if (this.embeddedBusy) throw new Error('O navegador embutido já está em uso. Escolha outro navegador ou espere terminar.')
    this.embeddedBusy = true
    return () => (this.embeddedBusy = false)
  }

  /** Abre o navegador escolhido, entrega ao trabalho e fecha no fim. */
  private async withBrowser<T>(
    { browser, viewport, visible, position, login, profile, clean, videoDir, network = '' }: Target,
    controller: AbortController,
    work: (port: BrowserPort) => Promise<T>,
  ): Promise<T> {
    if (browser === 'embutido') {
      const release = this.holdEmbedded()
      try {
        return await this.embedded.automate(viewport, () => (clean ? this.embedded.withCleanSession(() => work(this.embedded)) : work(this.embedded)), network)
      } finally {
        release()
      }
    }
    if (isOpenBrowser(browser)) {
      // Um teste que exige começar sem login nunca usa a sessão da pessoa.
      if (clean) return this.withBrowser({ browser: OPEN_BASE[browser].id, viewport, visible: true, position, login: false, clean, ...(videoDir ? { videoDir } : {}) }, controller, work)
      if (!this.openBrowsers) throw new Error('O navegador aberto não está disponível.')
      return this.drive(await ExternalBrowser.inOpen(await this.openBrowsers.work(browser), viewport), controller, work)
    }
    const { profiles } = this
    if (profile && !clean && profiles && keepsProfile(browser)) {
      const release = profiles.hold(browser)
      try {
        const external = await ExternalBrowser.launch({ id: browser, viewport, visible, position, login: null, videoDir: videoDir ?? null, profileDir: profiles.dir(browser), condition: network }).catch((error: Error) => {
          throw new Error(`O perfil do SentinelQA no ${BROWSER_LABEL[browser]} não abriu. Feche as janelas dele e tente de novo. Se continuar, a empresa pode bloquear a automação do navegador. Motivo: ${error.message.split('\n')[0]}`)
        })
        return await this.drive(external, controller, work)
      } finally {
        release()
      }
    }
    const session = login && !clean ? await this.embedded.login() : null
    const external = await ExternalBrowser.launch({ id: browser, viewport, visible, position, login: session, videoDir: videoDir ?? null, profileDir: null, condition: network })
    return this.drive(external, controller, work)
  }

  /** Entrega o celular ao trabalho. Se ele sair do cabo, o trabalho para. */
  private async withPhone<T>(who: 'teste' | 'agente', controller: AbortController, work: (android: NonNullable<Automation['android']>) => Promise<T>): Promise<T> {
    const { android } = this
    if (!android) throw new PhoneUnavailable('Nenhum aparelho conectado.')
    const release = android.use(who, () => controller.abort(new PhoneUnavailable(`O celular foi desconectado enquanto o ${who} o usava.`)))
    try {
      await android.ready(controller.signal)
      return await work(android)
    } finally {
      release()
    }
  }

  private isApp(id: number): boolean {
    return isAppTest(this.store.test(id), this.store.methods())
  }

  /** Testes e métodos que um agente pode aproveitar: os de sites ou, em um aplicativo, só os dele. */
  private reusable(app: string | null = null): { tests: TestCase[]; methods: Method[] } {
    const methods = this.store.methods()
    const tests = this.store.tests()
    if (!app) return { tests: tests.filter((test) => !isAppTest(test, methods)), methods: methods.filter(({ steps }) => !steps.some(isAppStep)) }
    return {
      tests: tests.filter((test) => isAppTest(test, methods) && appOf(expandSteps(test.steps, methods).steps) === app),
      methods: methods.filter(({ steps }) => steps.some(isAppStep) && [null, app].includes(appOf(steps))),
    }
  }

  private async drive<T>(external: ExternalBrowser, controller: AbortController, work: (port: BrowserPort) => Promise<T>): Promise<T> {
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
  private async withTest<T>(id: number, work: (test: Expanded, rounds: LeafStep[][], target: Target, controller: AbortController) => Promise<T>): Promise<T> {
    if (this.tests.has(id)) throw new Error('Este teste já está em execução.')
    this.checkFree()
    const saved = this.store.test(id)
    const { testBrowser, testWindow, testLogin, testProfile, environments, environment, data, network } = this.store.settings()
    const prepare = () => {
      // Os métodos abrem aqui: daqui em diante o motor só vê passos simples.
      const open = expandSteps(saved.steps, this.store.methods())
      const test = { ...saved, steps: inEnvironment(open.steps, environments, environment) }
      return { open, test, rounds: resolveSteps(test, environments, environment, data) }
    }
    let ready: ReturnType<typeof prepare>
    try {
      ready = prepare()
    } catch (error) {
      throw new NotReady((error as Error).message)
    }
    const { open, test, rounds } = ready
    const controller = new AbortController()
    const taken = [...this.tests.values()].map((item) => item.slot)
    const slot = [...taken, 0].map((_, index) => index).find((index) => !taken.includes(index))!
    this.tests.set(id, { controller, name: saved.name, step: 0, steps: saved.steps.length, example: 0, attempt: 1, attempts: 1, slot, environment, network: this.isApp(id) ? '' : networkIn(testBrowser, network) })
    this.emitProgress()
    try {
      const viewport = test.viewport ?? this.embedded.viewport
      return await work({ ...test, saved, from: open.from }, rounds, { browser: testBrowser, viewport, visible: testWindow, position: this.place(slot), login: testLogin, profile: testProfile, clean: startsClean(saved.session ?? '', open.steps) }, controller)
    } finally {
      this.tests.delete(id)
      this.emitProgress()
    }
  }

  private emitProgress(): void {
    this.emit('testProgress', [...this.tests].map(([testId, { name, step, steps, example, attempt, attempts, environment, network }]) => ({ testId, name, step, steps, example, attempt, attempts, environment, network })))
  }

  stopTest(id: number): void {
    this.tests.get(id)?.controller.abort(new Cancelled())
  }

  /** Encerra a execução em grupo: os testes em andamento param e os que faltam não começam. */
  stopTests(): void {
    if (!this.batch) return
    for (const queue of this.batch.queues) queue.length = 0
    for (const id of this.batch.running) this.stopTest(id)
  }

  /** Os limites para um trabalho do agente. */
  private limiter(port: BrowserPort | null): Limiter {
    return new Limiter(() => this.store.settings().agentLimits, port)
  }

  /** Executa vários testes. Navegador ausente ou interrupção do usuário param o que resta da fila. */
  async runTests(tests: Pick<TestCase, 'id'>[]): Promise<BatchResult> {
    if (this.batch) throw new Error('Já existe uma execução em grupo. Espere terminar.')
    const failedIds: number[] = []
    const result: BatchResult = { passed: 0, failed: [], failedIds }
    const block = (name: string, reason: string) => (result.blocked ??= []).push({ name, reason })
    const methods = this.store.methods()
    const apps = new Set(this.store.tests().flatMap((test) => (isAppTest(test, methods) ? [test.id] : [])))
    const ids = tests.map(({ id }) => id)
    // O celular é um só e atende um teste por vez, ao lado dos navegadores.
    const onPhone = ids.filter((id) => apps.has(id))
    const onSites = ids.filter((id) => !apps.has(id))
    const queues = [onSites, onPhone]
    const running = new Set<number>()
    const batch = { queues, running, progress: { total: ids.length, done: 0, failed: 0 } }
    this.batch = batch
    const advance = (done: number) => {
      batch.progress = { ...batch.progress, done: batch.progress.done + done, failed: result.failed.length }
      this.emit('batch', batch.progress)
    }
    advance(0)
    const work = async (queue: number[]) => {
      for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
        // Pode ter sido excluído ou iniciado à parte enquanto a fila andava.
        const saved = this.store.tests().find((test) => test.id === id)
        if (this.tests.has(id) || !saved) {
          if (saved) block(saved.name, 'Ele já estava em execução.')
          advance(1)
          continue
        }
        running.add(id)
        try {
          const { name, lastRun } = await this.runTest(id)
          if (lastRun?.ok) {
            result.passed++
            if (passedOnRetry(lastRun)) (result.retriedIds ??= []).push(id)
          } else {
            result.failed.push(name)
            failedIds.push(id)
          }
          advance(1)
        } catch (error) {
          // Só este teste não pode rodar: os outros seguem.
          if (error instanceof NotReady) {
            block(saved.name, error.message)
            advance(1)
            continue
          }
          if (queue === onPhone && error instanceof PhoneUnavailable) {
            const count = queue.length + 1
            result.skipped = { count, reason: error.message }
            queue.length = 0
            advance(count)
            continue
          }
          for (const item of queues) item.length = 0
          throw error
        } finally {
          running.delete(id)
        }
      }
    }
    try {
      const { testBrowser, testParallel, testProfile } = this.store.settings()
      // Um perfil só abre uma vez por navegador, e no navegador da pessoa um teste por vez não toma a tela dela.
      const workers = testBrowser === 'embutido' || isOpenBrowser(testBrowser) || (testProfile && keepsProfile(testBrowser)) ? 1 : Math.min(MAX_PARALLEL, Math.max(1, Math.round(testParallel) || 1))
      // Espera todos, mesmo com erro: a próxima execução em grupo só começa com os navegadores livres.
      const ended = await Promise.allSettled([...Array.from({ length: onSites.length ? workers : 0 }, () => work(onSites)), ...(onPhone.length ? [work(onPhone)] : [])])
      const failure = ended.find((item) => item.status === 'rejected')
      if (failure) throw failure.reason
      return result
    } finally {
      this.batch = null
      this.emit('batch', null)
    }
  }

  /** Um teste montado à mão passa pela mesma conferência, novo ou já existente. */
  saveTest({ id, copyOf, steps, ...form }: TestForm, viewport: Viewport): TestCase {
    if (id !== null && this.tests.has(id)) throw new Error('Este teste está em execução. Espere terminar para editar.')
    const [feature, name] = [form.feature.trim(), form.name.trim()]
    if (!feature || !name) throw new Error('Preencha a funcionalidade e o nome do teste.')
    const checked = checkSteps(steps, this.store.methods())
    const next = {
      feature,
      name,
      folder: parseFolder(form.folder),
      tags: parseTags(form.tags.join(' ')),
      covers: form.covers,
      steps: id === null ? this.screens.adopt(checked) : this.screens.relink(checked),
      examples: form.examples && checkCells(checkExamples(form.examples, checked), checked),
    }
    if (id === null) return this.store.addTest({ ...next, viewport, ...(copyOf !== undefined && { copyOf }) })
    const before = this.store.test(id)
    // O último resultado era dos passos anteriores. Trocar o nome ou a pasta não muda o que o teste faz.
    const same = JSON.stringify([next.steps, next.examples]) === JSON.stringify([before.steps, before.examples ?? null])
    return this.store.updateTest(id, { ...next, ...(same ? {} : { lastRun: null }) })
  }

  // ---- Depuração ----

  /** `runner` fica null enquanto o navegador ou o celular abre: parar vale desde o pedido. */
  private debug: { runner: StepRunner | null; controller: AbortController; turn: AbortController | null; ended: Promise<void> } | null = null

  /** Segura o navegador ou o celular aberto até a pessoa encerrar. Quem guarda a ordem e o que já rodou é a tela. */
  async startDebug({ id, steps }: Pick<TestForm, 'id' | 'steps'>): Promise<void> {
    // Outro pedido pode ter entrado na vez deste enquanto o anterior terminava.
    while (this.debug) await this.stopDebug()
    this.checkFree()
    const all = expandSteps(steps, this.store.methods()).steps
    const saved = id === null ? null : this.store.test(id)
    const controller = new AbortController()
    const { signal } = controller
    await new Promise<void>((ready, fail) => {
      const hold = async (runner: StepRunner) => {
        signal.throwIfAborted()
        debug.runner = runner
        this.emit('debug', true)
        ready()
        await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }))
      }
      const work = all.some(isAppStep)
        ? this.withPhone('teste', controller, ({ phone }) => hold(new AppDriver(phone, this.store.settings().appClear)))
        : this.withBrowser(
            { browser: 'embutido', viewport: saved?.viewport ?? this.embedded.viewport, visible: false, position: { x: 0, y: 0 }, login: false, profile: false, clean: startsClean(saved?.session ?? '', all) },
            controller,
            async (port) => {
              port.attend?.(true)
              await hold(new Driver(port, async () => {})).finally(() => port.attend?.(false))
            },
          )
      const ended: Promise<void> = work.catch(fail).finally(() => {
        this.debug = null
        this.emit('debug', false)
      })
      const debug: NonNullable<Automation['debug']> = (this.debug = { runner: null, controller, turn: null, ended })
    })
  }

  async debugStep(step: Step, examples: Examples | null, row: number): Promise<DebugResult> {
    const { debug } = this
    const runner = debug?.runner
    if (!debug || !runner) throw new Error('A depuração terminou. Comece de novo.')
    if (debug.turn) throw new Error('Espere o passo em andamento terminar.')
    const turn = (debug.turn = new AbortController())
    const settings = this.store.settings()
    const { environments, environment, data } = settings
    const started = Date.now()
    const result = (ok: boolean, message: string | null): DebugResult => ({
      ok,
      message: message && redact(message.replace(/^Passo 1: (.)/, (_, first: string) => first.toUpperCase()), { steps: [step], examples }, dataIn(settings, environment)),
      durationMs: Date.now() - started,
      ...(turn.signal.aborted && { paused: true }),
    })
    try {
      const methods = this.store.methods()
      const called = step.action === 'usar' ? callMethod(methods, step.method, step.values) : checkLeaf(step, 0)
      const open = inEnvironment(expandSteps(this.screens.relink([called]), methods).steps, environments, environment)
      const [round] = resolveSteps({ steps: open, examples: examples && { ...examples, rows: [examples.rows[row] ?? examples.rows.at(-1) ?? []] } }, environments, environment, data)
      // Lidas a cada passo: a pessoa pode aumentar a espera sem recomeçar a depuração.
      runner.waits = waitsOf(settings)
      const { failedStep, message } = await runner.runAll(round!, AbortSignal.any([turn.signal, debug.controller.signal]))
      if (failedStep === null) return result(true, step.action === 'ver-tela' ? 'A imagem só é comparada quando o teste é executado.' : null)
      return result(false, step.action === 'usar' ? `No passo ${failedStep + 1} do fluxo, ${describeStep(open[failedStep]!)}: ${message}` : message)
    } catch (error) {
      return result(false, (error as Error).message)
    } finally {
      debug.turn = null
    }
  }

  pauseDebug(): void {
    this.debug?.turn?.abort()
  }

  async stopDebug(): Promise<void> {
    const { debug } = this
    debug?.controller.abort(new Error('A depuração foi encerrada.'))
    await debug?.ended
  }

  async runTest(id: number, byAgent = false): Promise<TestCase> {
    const { testBrowser, testVideo } = this.store.settings()
    const videoDir = testVideo && !this.isApp(id) && testBrowser !== 'embutido' && hasVideoRecorder() ? mkdtempSync(join(tmpdir(), 'sentinelqa-video-')) : undefined
    try {
      return await this.recordRun(id, videoDir, byAgent)
    } finally {
      // Só o vídeo da falha foi copiado; o resto não fica no computador.
      try {
        if (videoDir) rmSync(videoDir, { recursive: true, force: true, maxRetries: 3 })
      } catch {
        // Um arquivo ainda preso na pasta temporária não muda o resultado do teste.
      }
    }
  }

  private recordRun(id: number, videoDir: string | undefined, byAgent: boolean): Promise<TestCase> {
    return this.withTest(id, async (test, rounds, target, controller) => {
      const settings = this.store.settings()
      const { environment, testWatch } = settings
      const watching = testWatch && target.browser === 'embutido'
      const waits = waitsOf(settings)
      const app = this.isApp(id)
      const network = app ? '' : networkIn(target.browser, settings.network)
      const limit = 1 + Math.min(MAX_RETRIES, Math.max(0, Math.round(settings.retries) || 0))
      const started = Date.now()
      let device: string | undefined
      const onStep = async (example: number, step: number) => {
        Object.assign(this.tests.get(id)!, { step: test.from[step]!.step, example })
        this.emitProgress()
      }
      /** Quem executa é um agente: os limites valem, e uma recusa não é uma falha do teste. */
      const limited = (driver: StepRunner, port: BrowserPort | null) => {
        if (!byAgent) return () => {}
        const limiter = this.limiter(port)
        const perform = driver.perform.bind(driver)
        driver.guard = limiter
        driver.perform = (step, signal) => limiter.perform(step, () => perform(step, signal))
        return () => {
          if (limiter.refusal) throw new Error(`${limiter.refusal.message} Este teste só pode ser executado pela pessoa, no SentinelQA.`)
        }
      }
      const attempt = async (): Promise<Attempt> => {
        const began = Date.now()
        const out: Attempt = { failures: [], screens: [], found: [], checked: new Map(), times: [], video: null, final: false }
        const { failures } = out
        const runInApp = () =>
          this.withPhone('teste', controller, async (android) => {
            device = android.deviceName
            for (const [example, steps] of rounds.entries()) {
              // Cada linha começa com o aplicativo aberto do início.
              const driver = new AppDriver(android.phone, this.store.settings().appClear)
              driver.waits = waits
              const confirm = limited(driver, null)
              const { failedStep, message, needsPerson } = await driver.runAll(steps, controller.signal, (step) => onStep(example, step))
              confirm()
              if (controller.signal.aborted) throw controller.signal.reason
              if (failedStep !== null) {
                out.final ||= needsPerson === true
                failures.push({ example, failedStep, message: message ?? 'Falhou.', url: '', ...(await android.failure(appOf(steps)!, (Date.now() - began) / 1000)) })
              }
            }
          })
        if (app) await runInApp()
        else for (const [example, steps] of rounds.entries()) {
          // Cada linha começa em um navegador novo: uma não herda a sessão da outra.
          let at = 0
          const film = await this.withBrowser({ ...target, network, ...(videoDir ? { videoDir } : {}) }, controller, async (port) => {
            const [opened, before] = [new Date().toISOString(), new Set(port.consoleErrors())]
            const driver = new Driver(port, this.screenCheck(id, target, test.examples ? example + 1 : 0, out.screens), (problems, page) => {
              out.found.push(problems.map((problem) => ({ ...problem, ...test.from[at]! })))
              out.checked.set(at, page)
            }, (time) => out.times.push(time))
            driver.waits = waits
            const confirm = limited(driver, port)
            const { failedStep, message, needsPerson } = await driver.runAll(steps, controller.signal, async (step) => {
              at = step
              await onStep(example, step)
              if (watching && step > 0) await new Promise((resolve) => setTimeout(resolve, WATCH_PAUSE))
            })
            confirm()
            if (failedStep === null || controller.signal.aborted) return null
            out.final ||= needsPerson === true
            // Sem a imagem, o resultado continua valendo.
            failures.push({ example, failedStep, message: message ?? 'Falhou.', url: port.url, image: await port.screenshot().catch(() => null), seen: await seenIn(driver, port, opened, before) })
            return port instanceof ExternalBrowser ? port.video : null
          })
          // O arquivo só fica completo depois que o navegador fecha.
          out.video ??= (await film?.path().catch(() => null)) ?? null
          if (controller.signal.aborted) throw new Error(abortMessage(controller.signal))
        }
        return out
      }

      let result = await attempt()
      const firstTry = result
      let attempts = 1
      while (result.failures.length && !result.final && attempts < limit) {
        // Interromper vale também no intervalo entre uma tentativa e outra.
        if (controller.signal.aborted) throw new Error(abortMessage(controller.signal))
        Object.assign(this.tests.get(id)!, { step: 0, example: 0, attempt: attempts + 1, attempts: limit })
        this.emitProgress()
        try {
          result = await attempt()
        } catch (error) {
          // O celular saiu do cabo ou o navegador não abriu de novo: vale a falha que já foi vista.
          if (controller.signal.aborted && !(controller.signal.reason instanceof PhoneUnavailable)) throw error
          break
        }
        attempts++
      }

      const data = dataIn(settings, environment)
      /** Onde e por que a tentativa parou, em posições do teste salvo e sem senhas. */
      const pointOf = ({ failures }: Attempt): FailurePoint | null => {
        const [first] = failures
        if (!first) return null
        const origin = test.from[first.failedStep]!
        const called = test.saved.steps[origin.step]!
        const step = test.steps[first.failedStep]!
        // Dentro de um método, a mensagem diz também em que passo dele o teste parou.
        const inside = called.action === 'usar' ? `No passo ${origin.part! + 1} do fluxo "${called.method}", ${describeStep(step)}: ` : ''
        const detail = redact(inside + first.message, test, data)
        const { shot, seen } = first
        const clean = (text: string) => maskText(redact(text, test, data))
        return {
          failedStep: origin.step,
          ...(origin.part === undefined ? {} : { failedPart: origin.part }),
          message: test.examples ? `${failures.length} de ${rounds.length} exemplos falharam. Exemplo ${first.example + 1}: ${detail}` : detail,
          ...(test.examples ? { failedExamples: failures.map(({ example }) => example) } : {}),
          ...(shot && { failedApp: { package: shot.app.package, version: shot.app.version, activity: shot.app.activity, notice: shot.app.notice, viewport: shot.viewport, crash: shot.app.crash && redact(shot.app.crash, test, data) } }),
          ...(app ? {} : { failedPage: { url: redact(step.action === 'ver-seguranca' ? safeUrl(first.url) : first.url, test, data), viewport: target.viewport } }),
          ...(seen && { seen: { calls: seen.calls.map(clean), errors: seen.errors.map(clean), text: clean(seen.text) } }),
        }
      }
      const { failures, screens, found, checked, times, video } = result
      const failedStep = failures[0]?.failedStep ?? null
      const point = pointOf(result)
      const firstFailure = attempts > 1 ? pointOf(firstTry) : null
      const tried = { ...(network && { network }), ...(attempts > 1 && { attempts }) }
      const run: TestRun = {
        startedAt: new Date(started).toISOString(),
        durationMs: Date.now() - started,
        ok: !point,
        failedStep: null,
        message: null,
        browser: app ? null : target.browser,
        ...(device ? { device } : {}),
        environment,
        ...tried,
        ...(test.examples ? { failedExamples: [] } : {}),
        ...(checked.size
          ? {
              problems: mergeProblems(found).map((problem) => ({
                ...problem,
                elements: problem.elements.map(({ place, evidence, fix, mark }) => ({ place: redact(place, test, data), evidence: redact(evidence, test, data), fix: redact(fix, test, data), ...(mark && { mark }) })),
                ...(problem.rest && { rest: problem.rest.map((element) => ({ ...element, place: redact(element.place, test, data) })) }),
              })),
              checked: [...checked].map(([step, { url, ...rest }]) => ({ ...rest, ...test.from[step]!, url: redact(url.replace(/[?#].*$/s, ''), test, data) })),
            }
          : {}),
        ...point,
        ...(firstFailure && { firstFailure }),
      }
      this.store.addRun({
        kind: 'teste',
        title: test.name,
        startedAt: run.startedAt,
        durationMs: run.durationMs,
        ok: run.ok,
        message: run.message,
        connector: null,
        model: null,
        costUsd: null,
        browser: run.browser ?? null,
        ...(device ? { device } : {}),
        testId: id,
        environment,
        ...tried,
        ...(times.length ? { times: times.map((time) => ({ ...time, page: redact(time.page, test, data) })) } : {}),
        actions: test.steps
          .slice(0, failedStep === null ? undefined : failedStep + 1)
          .map((step, index) => ({ text: redact(describeStep(step), test, data), ok: index !== failedStep })),
      })
      const updated = this.store.updateTest(id, { lastRun: run }, failures[0]?.image, video, firstFailure && { image: firstTry.failures[0]!.image, video: firstTry.video })
      for (const screen of screens) this.store.saveScreen(id, screen)
      return updated
    })
  }

  /** Cada navegador, tamanho e linha de exemplo tem a própria imagem: as letras mudam de um para outro. */
  private screenCheck(id: number, { browser, viewport }: Target, example: number, pending: PendingScreen[]) {
    return async ({ name, tolerance }: ScreenStep, shoot: () => Promise<Buffer>): Promise<void> => {
      const label = `${name}, ${BROWSER_LABEL[browser]}, ${viewport.width} x ${viewport.height}${example ? `, exemplo ${example}` : ''}`
      const key = createHash('sha256').update(label).digest('hex').slice(0, 24)
      const approved = this.store.approvedScreen(id, key)
      let current = await shoot()
      if (!approved) {
        pending.push({ key, label, current, difference: null })
        throw new NeedsPerson(`A tela "${name}" ainda não tem uma imagem aprovada neste navegador e tamanho. Confira a imagem do teste e aprove.`)
      }
      let result = compareShots(approved, current)
      // Uma imagem ou fonte que chega depois não é uma mudança.
      for (let retry = 0; retry < 3 && (!result || result.ratio * 100 > tolerance); retry++) {
        await new Promise((resolve) => setTimeout(resolve, 500))
        current = await shoot()
        result = compareShots(approved, current)
      }
      if (result && result.ratio * 100 <= tolerance) return
      pending.push({ key, label, current, difference: result?.difference ?? null })
      throw new Error(result ? `A tela "${name}" mudou ${percentText(result.ratio)}, e o aceito é ${percentText(tolerance / 100)}.` : `A tela "${name}" está com um tamanho diferente do aprovado.`)
    }
  }

  private problem(id: number, index: number): { test: TestCase; problem: Problem } {
    const test = this.store.test(id)
    const problem = test.lastRun?.problems?.[index]
    if (!problem) throw new Error('Este problema não está mais no resultado. Execute o teste de novo.')
    return { test, problem }
  }

  /** Troca os problemas aceitos do passo. O resultado que já existe não muda. */
  private rewriteAccepted(test: TestCase, { step: index, part }: Problem, change: (list: Accepted[]) => Accepted[]): TestCase {
    const next = (step: Step | undefined): LeafStep => {
      if (!findsProblems(step)) throw new Error('O passo mudou depois desta execução. Execute o teste de novo.')
      const { accepted = [], ...rest } = step
      const list = change(accepted)
      return { ...rest, ...(list.length ? { accepted: list } : {}) }
    }
    const outer = test.steps[index]
    if (outer?.action !== 'usar') this.store.rewriteSteps({ ...test, steps: test.steps.with(index, next(outer)) })
    else {
      const method = this.store.methods().find(({ name }) => name === outer.method)
      if (!method) throw new Error(`O fluxo ${outer.method} não existe mais.`)
      this.store.updateMethod(method.name, { ...method, steps: method.steps.with(part!, next(method.steps[part!])) })
    }
    return this.store.test(test.id)
  }

  acceptProblem(id: number, index: number, { reason, by, until }: Pick<Accepted, 'reason' | 'by' | 'until'>): TestCase {
    if (this.tests.has(id)) throw new Error('Espere o teste terminar.')
    const { test, problem } = this.problem(id, index)
    const at = localDay(new Date())
    const spots = spotsOf(problem)
    const added = checkAccepted({ rule: problem.rule, title: problem.title, elements: spots.map(({ place }) => place), ...(spots.some(({ mark }) => mark) && { marks: spots.map(({ mark = '' }) => mark) }), reason, by, at, ...(until ? { until } : {}) }, at)
    return this.rewriteAccepted(test, problem, (list) => [
      // Um aceite novo para os mesmos elementos toma o lugar do que venceu.
      ...list.filter((item) => item.rule !== added.rule || !item.elements.every((place, index) => spots.some((element) => element.place === place && (element.mark ?? '') === (item.marks?.[index] ?? '')))),
      added,
    ])
  }

  rejectProblem(id: number, index: number): TestCase {
    if (this.tests.has(id)) throw new Error('Espere o teste terminar.')
    const { test, problem } = this.problem(id, index)
    return this.rewriteAccepted(test, problem, (list) => list.filter((item) => !sameAccepted(item, problem.accepted)))
  }

  /** A IA de uma tarefa, sem trocar por outra. Uma escolha da pessoa é conferida antes de qualquer pedido. A de sempre segue direto, e o uso diz o motivo se falhar. */
  async readyAi(task: AiTask, ai?: AiChoice): Promise<AiChoice> {
    const choice = ai ?? taskAi(this.store.settings(), task)
    const { connector, model } = this.model(choice)
    if (ai) await confirmReady(connector, model, 'escolha outra IA')
    else if (this.store.settings().taskModels[task]) await confirmReady(connector, model, 'volte à IA de sempre em Configurações, Modelos e gastos')
    return choice
  }

  /** Um pedido só, com o gasto registrado também quando falha. */
  private async askOnce(title: string, { connector, model }: { connector: Connector; model: string }, prompt: string, signal: AbortSignal): Promise<Answer> {
    this.spending.check(connector)
    const started = Date.now()
    const record = (message: string | null, spent: Partial<Omit<Answer, 'text'>>) =>
      this.store.addRun({
        kind: 'texto',
        title: title.slice(0, 200),
        startedAt: new Date(started).toISOString(),
        durationMs: Date.now() - started,
        ok: message === null,
        message,
        connector: connector.name,
        model: spent.model ?? (model || null),
        costUsd: this.spending.add(randomUUID(), connector, model, { costUsd: spent.costUsd ?? null, ...(spent.usage && { usage: spent.usage }) }),
        ...(spent.estimatedTokens !== undefined && { estimatedTokens: spent.estimatedTokens }),
        ...(spent.usage && { usage: spent.usage }),
        browser: null,
        actions: [],
      })
    const answer = await connector.ask(prompt, model, signal).catch((error) => {
      record((error as Error).message, spentOn(error))
      throw error
    })
    record(null, answer)
    return answer
  }

  /** Falhas que a IA está explicando agora, pelo teste. */
  private explaining = new Map<number, AbortController>()

  /** Pergunta à IA de onde veio a última falha, só com o que a execução guardou. O teste não roda de novo. */
  async explainFailure(id: number, ai?: AiChoice): Promise<TestCase> {
    const test = this.store.test(id)
    const run = test.lastRun
    if (!run || run.ok || run.failedStep === null) throw new Error('A última execução deste teste não falhou.')
    if (this.explaining.has(id)) throw new Error('A IA já está explicando esta falha.')
    const controller = new AbortController()
    this.explaining.set(id, controller)
    try {
      const chosen = this.model(await this.readyAi('corrigir', ai))
      const settings = this.store.settings()
      const data = allData(settings)
      const clean = (text: string) => (settings.mask ? maskText : String)(redact(text, test, data))
      const history = this.store.testHistory()
      const others = this.store.tests().flatMap(({ id: other, name }) => (other === id ? [] : (history[other] ?? []).slice(0, 1).map(({ startedAt, ok, message }) => ({ name, startedAt, ok, message }))))
      const past = (history[id] ?? []).filter(({ startedAt }) => startedAt < run.startedAt)
      const prompt = buildFailurePrompt({ test, run, past, others, clean })
      const { text } = await this.askOnce(`Explicação da falha do teste ${test.name}`, chosen, prompt, controller.signal)
      return this.store.noteFailure(id, run.startedAt, { explained: parseExplanation(text) })
    } catch (error) {
      throw controller.signal.aborted ? new Error(abortMessage(controller.signal)) : error
    } finally {
      this.explaining.delete(id)
    }
  }

  stopExplaining(id: number): void {
    this.explaining.get(id)?.abort(new Cancelled())
  }

  /** Reproduz o teste até o ponto da falha e pergunta à IA qual elemento substitui o antigo. */
  proposeRepair(id: number, ai?: AiChoice): Promise<Repair> {
    if (this.isApp(id)) return Promise.reject(new Error('A correção por IA ainda não funciona em testes de aplicativo.'))
    // Recusado aqui, antes de abrir o navegador.
    try {
      this.spending.check(this.model(ai ?? taskAi(this.store.settings(), 'corrigir')).connector)
    } catch (error) {
      return Promise.reject(error)
    }
    return this.withTest(id, async (test, rounds, target, controller) => {
      const { signal } = controller
      // A IA conferida é a mesma que recebe o pedido, também se a escolha mudar agora.
      const { connector, model } = this.model(await this.readyAi('corrigir', ai))
      if (signal.aborted) throw new Error(abortMessage(signal))
      const steps = rounds[test.lastRun?.failedExamples?.[0] ?? 0] ?? rounds[0]!
      const { failedStep, page } = await this.withBrowser(target, controller, async (port) => {
        // Aqui só interessa chegar ao elemento que falhou.
        const driver = new Driver(port, async () => {})
        driver.waits = waitsOf(this.store.settings())
        const result = await driver.runAll(steps, signal)
        if (signal.aborted) throw new Error(abortMessage(signal))
        return { ...result, page: await driver.snapshot() }
      })
      if (failedStep === null) throw new Error('O teste passou agora. Não há o que corrigir.')
      const step = test.steps[failedStep]!
      if (!('target' in step)) throw new Error('A falha não é de elemento: o comportamento do sistema mudou ou há um defeito.')
      const { step: stepIndex, part } = test.from[failedStep]!
      const called = test.saved.steps[stepIndex]!
      const prompt = buildRepairPrompt(describeStep(step), step.target, page, this.store.settings().mask)
      // O teste levou um tempo, e outro trabalho pode ter chegado ao limite.
      const answer = await this.askOnce(`Correção do teste ${test.name}`, { connector, model }, prompt, signal)
      const match = /"ref"\s*:\s*(\d+)/.exec(answer.text)
      const element = match && page.elements[Number(match[1])]
      if (!element) throw new Error('A IA não encontrou um elemento equivalente. Pode ser um defeito no sistema.')
      return {
        stepIndex,
        ...(called.action === 'usar' && part !== undefined ? { method: called.method, part } : {}),
        target: { label: element.label, selectors: element.selectors, ...(step.target.element === undefined ? {} : { element: step.target.element }) },
      }
    })
  }

  applyRepair(id: number, { stepIndex, method: name, part, target }: Repair): TestCase {
    const { steps } = this.store.test(id)
    const screen = target.element === undefined ? undefined : this.store.siteScreens().find(({ elements }) => elements.some((element) => element.id === target.element))
    if (screen) {
      // O elemento é um só: a correção chega a todos os testes que o usam.
      const elements = screen.elements.map((element) => (element.id === target.element ? { ...element, selectors: target.selectors, status: null, checkedAt: null } : element))
      this.screens.save({ ...screen, elements })
      return this.store.updateTest(id, { lastRun: null })
    }
    if (name !== undefined) {
      const method = this.store.methods().find((item) => item.name === name)
      const inner = method?.steps[part ?? -1]
      if (!method || !inner || !('target' in inner)) throw new Error('Este passo não pode ser corrigido.')
      this.store.updateMethod(name, { ...method, steps: method.steps.with(part!, { ...inner, target }) })
      return this.store.updateTest(id, { lastRun: null })
    }
    const step = steps[stepIndex]
    if (!step || !('target' in step)) throw new Error('Este passo não pode ser corrigido.')
    return this.store.updateTest(id, { steps: steps.with(stepIndex, { ...step, target }), lastRun: null })
  }

  // ---- Agentes ----

  private open({ goal, mode, browser, viewport, app }: Pick<AgentOptions, 'goal' | 'mode' | 'browser' | 'viewport' | 'app'>, title: string, { connector, model, turns }: Pick<AgentState, 'connector' | 'model' | 'turns'>): Session {
    if (this.sessions.filter(({ state }) => state.running).length >= MAX_AGENTS) {
      throw new Error(`O limite é de ${MAX_AGENTS} agentes ao mesmo tempo. Espere um terminar.`)
    }
    if (app) this.android?.free()
    else if (browser === 'embutido' && this.embeddedBusy) {
      throw new Error('O navegador embutido já está em uso. Escolha outro navegador para este agente.')
    }
    this.checkFree()
    const run = randomUUID()
    const session: Session = {
      run,
      controller: new AbortController(),
      inbox: [],
      resume: null,
      connector: null,
      waived: new Set(),
      stopped: false,
      limiter: null,
      refusals: new Map(),
      news: [],
      state: {
        id: this.nextId++,
        title,
        run,
        goal,
        mode,
        browser: app ? null : browser,
        ...(app && { app: app.package }),
        connector,
        model,
        turn: 0,
        turns,
        planned: 0,
        bugs: 0,
        concluding: false,
        viewport: viewport ?? this.embedded.viewport,
        running: true,
        waiting: null,
        paused: null,
        costUsd: null,
        unpriced: 0,
        gauges: [],
        entries: [],
        testIds: [],
        doubts: 0,
      },
    }
    this.sessions.push(session)
    this.add(session, 'pedido', goal)
    return session
  }

  /** `part` vem de outro agente, que dividiu o pedido. */
  startAgent(options: AgentOptions, position: Position | null, part?: { site: string | null }): number {
    const { goal, context } = options
    const app = options.app ?? null
    // Quem cita várias telas sem escolher a deste agente recebe a de notebook, e os outros abrem as demais.
    if (!options.viewport && !part && !app && asksTeam(goal)) options = { ...options, viewport: SCREENS.notebook }
    if (app && !isPackage(app.package)) throw new Error('Escolha o aplicativo que o agente vai testar.')
    // Quem não escreve o endereço quer testar o que está vendo.
    const site = part ? part.site : app || hostsIn(`${goal} ${context}`).length ? null : pageOnly(this.embedded.url)
    if (site === '') throw new Error('Abra o sistema na aba Navegador, ou escreva o endereço dele no pedido.')
    // Os agentes que este abrir seguem com a mesma IA, mesmo que a configuração mude.
    options = { ...options, ai: options.ai ?? taskAi(this.store.settings(), options.mode) }
    const { connector, model } = this.model(options.ai!)
    this.spending.check(connector)
    const use: ContextUse = { limit: limitFor(this.store.settings().contextLimits, connector.id), calls: 0, largest: 0, parts: {} }
    // Um pedido que não cabe é recusado aqui, antes de abrir o navegador.
    buildAgentPrompt({ ...this.known(`${goal} ${context}`, options.docs, new Set(), app?.package), app: app?.package ?? null, goal, mode: options.mode, context, site, history: [], page: null, failures: [], consoleErrors: [], turnsLeft: 1, limit: use.limit })
    const where = app ? app.package : (hostsIn(`${goal} ${context}`)[0] ?? (site && URL.canParse(site) ? new URL(site).host : ''))
    const session = this.open(options, `${WORK_NAME[options.mode]}${where && ` em ${where}`}`, { connector: connector.id, model, turns: AGENT_TURNS[options.mode][options.duration ?? 'normal'] })
    session.connector = connector
    this.measure(session)
    let tokens: number | undefined
    let usage: TokenUse | undefined
    let used = model || null
    const ask = async (prompt: string, fixed: number): Promise<Answer> => {
      const count = (answer: Pick<Answer, 'costUsd' | 'usage'>) => {
        const cost = this.spending.add(session.state.run, connector, model, answer)
        this.patch(session, cost === null ? { unpriced: session.state.unpriced + 1 } : { costUsd: (session.state.costUsd ?? 0) + cost })
        this.measure(session)
        usage = addUse(usage, answer.usage)
      }
      const answer = await connector.ask(prompt, model, session.controller.signal, fixed).catch((error) => {
        count(spentOn(error))
        throw error
      })
      count(answer)
      if (answer.estimatedTokens !== undefined) tokens = (tokens ?? 0) + answer.estimatedTokens
      used = answer.model ?? used
      return answer
    }
    const target = { browser: options.browser, viewport: session.state.viewport, visible: options.showWindow, position, login: options.useLogin, profile: options.useProfile === true, app }
    void this.run(session, target, () => ({ connector: connector.name, model: used, costUsd: session.state.costUsd, ...(tokens !== undefined && { estimatedTokens: tokens }), ...(usage && { usage }), ...(use.calls && { context: use }) }), (work) => this.loop(work, ask, use, { ...options, site }, part ? null : options))
    return session.state.id
  }

  /** Abre um navegador para o agente da IDE. Ele aparece entre os agentes e pode ser interrompido como os outros. */
  startIde(
    { goal, browser, viewport, showWindow, useLogin, useProfile }: Pick<AgentOptions, 'goal' | 'browser' | 'viewport' | 'showWindow' | 'useLogin' | 'useProfile'>,
    position: Position | null,
    url: string,
  ): Promise<IdeAgent> {
    const session = this.open({ goal, mode: 'tarefa', browser, viewport }, maskText(goal).slice(0, 80), { connector: 'ide', model: '', turns: null })
    const { signal } = session.controller
    const target = { browser, viewport: session.state.viewport, visible: showWindow, position, login: useLogin, profile: useProfile === true }
    return new Promise((resolve, reject) => {
      const ended: Promise<void> = this.run(session, target, () => ({ connector: 'IDE', model: null, costUsd: null }), (context) =>
        new Promise<void>((finish) => {
          // Interrompido enquanto o navegador abria: o aviso já passou.
          if (signal.aborted) return finish()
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
    const { session, port, signal, history } = context
    const clean = (text: string) => (this.store.settings().mask ? maskText(text) : text)
    let page: PageSnapshot = { url: '', title: '', text: '', elements: [] }
    const check = () => {
      if (signal.aborted) throw new Error(`${abortMessage(signal)} Pergunte ao usuário antes de abrir outro navegador.`)
      if (!session.state.running) throw new Error('Este navegador já foi encerrado.')
    }
    const notes = () => [...session.news.splice(0), ...session.inbox.splice(0).map((text) => `O usuário orienta: ${text}`)]
    const read = async (): Promise<string> => {
      check()
      page = await this.look(context)
      this.showPreview(session, port)
      const failures = describeFailures(port.failures().slice(-15), port.consoleErrors())
      return [...notes(), clean(`${describePage(page)}\n\nFalhas observadas:\n${failures}`)].join('\n\n')
    }
    return {
      read,
      act: async (actions) => {
        check()
        const before = history.length
        await this.act(context, actions, page, allowed)
        return `${clean(history.slice(before).join('\n'))}\n\n${await read()}`
      },
      learn: (lesson) => {
        check()
        return this.takeNote(context, lesson)
      },
      report: async (bug, requestId, place) => {
        check()
        return this.reportBug(context, bug, requestId, defectPlace(page.elements, place))
      },
      save: (named) => {
        check()
        return this.saveSteps(context, named, true)
      },
      notes,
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

  /** Termina com o que já existe: a IA ganha só mais uma rodada, para fechar o cenário atual. */
  conclude(id: number): void {
    const session = this.session(id)
    if (!session.state.running || session.state.concluding) return
    if (session.state.turns === null) throw new Error('Quem conduz este agente é a IDE. Peça para concluir no chat dela, ou interrompa aqui.')
    this.patch(session, { concluding: true })
    // No teto de gasto, a última rodada também custa: a decisão continua com a pessoa.
    if (!session.state.paused) session.resume?.()
  }

  /** A pessoa terminou o que só ela podia fazer. */
  resume(id: number): void {
    const session = this.session(id)
    if (!session.state.paused) session.resume?.()
  }

  instruct(id: number, text: string): void {
    const session = this.session(id)
    if (!session.state.running) throw new Error('Este agente já terminou. Inicie outro.')
    if (session.state.concluding) throw new Error('Este agente está concluindo e não lê mais orientações. Inicie outro.')
    session.inbox.push(text)
    this.add(session, 'pedido', text)
    // Quem responde a um agente parado quer que ele siga. No teto de gasto, seguir é outra decisão.
    if (!session.state.paused) session.resume?.()
  }

  // ---- Limites do agente ----

  /** Lê a página. Se ela foi sozinha para um site fora da lista, volta antes de ler. */
  private look(context: Context): Promise<PageSnapshot> {
    return context.limiter.read(() => context.driver.snapshot(), (refusal) => this.refuse(context, refusal))
  }

  private perform({ limiter, driver, signal }: Context, step: LeafStep, written: LeafStep = step): Promise<void> {
    return limiter.perform(step, () => driver.perform(step, signal), written.action === 'requisicao' ? written.url : undefined)
  }

  /** Mostra a recusa no registro. Uma igual a outra ainda não liberada só aumenta a contagem dela. */
  private refuse({ session, actions, history }: Context, refusal: LimitRefusal, entry?: number): void {
    const [known] = [...session.refusals].find(([, item]) => item.refusal.key === refusal.key && !item.released) ?? []
    if (known !== undefined) {
      const times = (session.state.entries.find(({ id }) => id === known)?.limit?.times ?? 1) + 1
      this.patch(session, { entries: session.state.entries.filter(({ id }) => id !== entry) })
      this.update(session, known, { limit: { times, released: false } })
    } else {
      const id = entry ?? this.add(session, 'acao', refusal.message)
      session.refusals.set(id, { refusal, released: false })
      this.update(session, id, { text: refusal.message, outcome: 'limite', limit: { times: 1, released: false } })
    }
    actions.push({ text: refusal.message.replace(/\.$/, ''), ok: false })
    history.push(`${refusal.message} É um limite da pessoa, e não um defeito. Não insista nem tente o mesmo de outra forma: siga por outro caminho ou diga na conclusão o que ficou de fora.`)
  }

  /** A pessoa libera uma ação barrada, pelo botão do registro. Vale uma vez, e quem decide se ainda precisa dela é o agente. */
  releaseLimit(id: number, entry: number): void {
    const session = this.session(id)
    const found = session.refusals.get(entry)
    if (!session.state.running) throw new Error('Este agente já terminou. Inicie outro.')
    if (session.state.concluding) throw new Error('Este agente está concluindo e não faz mais ações. Inicie outro.')
    if (!found || !session.limiter) throw new Error('Esta ação não está mais no registro.')
    if (found.released) return
    found.released = true
    session.limiter.release(found.refusal.key)
    this.update(session, entry, { limit: { times: session.state.entries.find((item) => item.id === entry)?.limit?.times ?? 1, released: true } })
    session.news.push(`A pessoa liberou uma vez: ${found.refusal.what}.`)
  }

  /** O que os limites impediram, para a mensagem final. Vazio quando nada ficou de fora. */
  private leftOut({ refusals }: Session): string {
    const texts = [...new Set([...refusals.values()].flatMap(({ refusal, released }) => (released ? [] : [refusal.message])))]
    if (!texts.length) return ''
    return `Pelos limites do agente, ficou de fora: ${texts.slice(0, 3).join(' ')}${texts.length > 3 ? ` E mais ${texts.length - 3}.` : ''}`
  }

  // ---- Teto de gasto ----

  private gauges({ state, connector, waived }: Session): SpendGauge[] {
    if (!connector) return []
    const { run } = this.store.settings().spendLimits
    const month = this.spending.monthGauge(connector)
    const all: SpendGauge[] = [...(run !== null && state.costUsd !== null ? [{ kind: 'execucao' as const, spent: state.costUsd, limit: run }] : []), ...(month ? [month] : [])]
    return all.filter(({ kind }) => !waived.has(kind))
  }

  private measure(session: Session): void {
    this.patch(session, { gauges: this.gauges(session) })
  }

  private measureAll(): void {
    for (const session of this.sessions) if (session.state.running && session.connector) this.measure(session)
  }

  /** Os tetos ou os preços mudaram: quem estava parado confere de novo. */
  limitsChanged(): void {
    this.measureAll()
    for (const { state, resume } of this.sessions) if (state.paused) resume?.()
  }

  /** Decisão da pessoa sobre um agente parado no teto. */
  continue(id: number, choice: SpendChoice): void {
    const session = this.session(id)
    this.measure(session)
    const { paused, gauges } = session.state
    if (!paused || !session.state.running) throw new Error('Este agente não está parado no limite de gasto.')
    if (choice.way === 'aumentar') {
      const { spent = 0 } = gauges.find(({ kind }) => kind === paused) ?? {}
      const limits = checkSpendLimits({ ...this.store.settings().spendLimits, [paused === 'mes' ? 'month' : 'run']: choice.limit })
      if (isOver({ spent, limit: choice.limit })) throw new Error(`Escreva um valor maior que ${usd(spent)}, o que já foi gasto.`)
      this.store.saveSettings({ spendLimits: limits })
      return this.limitsChanged()
    }
    if (choice.way === 'so-esta') session.waived.add(paused)
    else session.stopped = true
    this.measure(session)
    session.resume?.()
  }

  /** Para antes da próxima rodada enquanto houver um teto estourado. */
  private async waitForMoney(session: Session, signal: AbortSignal): Promise<void> {
    for (;;) {
      this.measure(session)
      const over = session.state.gauges.find(isOver)
      if (!over) break
      const news = session.state.paused !== over.kind
      // O mês pode virar com o agente parado.
      const turn = setInterval(() => this.gauges(session).some(isOver) || session.resume?.(), 30_000)
      await new Promise<void>((resolve) => {
        session.resume = resolve
        if (signal.aborted) return resolve()
        signal.addEventListener('abort', () => resolve(), { once: true })
        this.patch(session, { paused: over.kind, waiting: pauseText(over) })
        if (news) this.onWaiting(session.state)
      })
      clearInterval(turn)
      session.resume = null
      if (signal.aborted || session.stopped) this.patch(session, { paused: null, waiting: null })
      if (signal.aborted) throw signal.reason
      if (session.stopped) throw new Error(stoppedText(session.state.testIds.length))
    }
    if (session.state.paused) this.patch(session, { paused: null, waiting: null })
  }

  remove(id: number): void {
    if (this.session(id).state.running) throw new Error('Interrompa o agente antes de remover.')
    this.sessions = this.sessions.filter(({ state }) => state.id !== id)
    this.emit('agents', this.agents)
  }

  private async run(
    session: Session,
    target: Target,
    source: () => Pick<Run, 'connector' | 'model' | 'costUsd' | 'estimatedTokens' | 'usage' | 'context'>,
    /** Devolve por que terminou, quando há o que dizer. */
    work: (context: Context) => Promise<string | void>,
  ): Promise<void> {
    const { signal } = session.controller
    const started = Date.now()
    const actions: Context['actions'] = []
    const history: string[] = []
    let failure: string | null = null
    let watching: NodeJS.Timeout | undefined
    let shared: BrowserPort | undefined
    session.record = (message) => {
      session.record = undefined
      this.store.addRun({
        kind: 'agente',
        title: session.state.title,
        startedAt: new Date(started).toISOString(),
        durationMs: Date.now() - started,
        ok: message === null,
        message,
        ...source(),
        browser: target.app ? null : target.browser,
        ...(session.state.device && { device: session.state.device }),
        actions,
      })
    }
    try {
      const begin = (port: AgentPort, driver: AgentDriver, site: BrowserPort | null) => {
        const limiter = (session.limiter = driver.guard = this.limiter(site))
        if (site) (shared = site).unseen = limiter.hides
        // A imagem segue a tela também enquanto a IA pensa. Com a pessoa digitando, ela para.
        watching = setInterval(() => !session.state.waiting && this.showPreview(session, port), PREVIEW_EVERY)
        return work({ session, limiter, port, driver, signal, steps: [], start: 0, actions, history, hidden: new Set(), scrolled: false, plan: [], entered: false, progress: new Progress() })
      }
      const { app } = target
      const reason = await (app
        ? this.withPhone('agente', session.controller, async (android) => {
            const { width, height } = await android.phone.read()
            this.patch(session, { device: android.deviceName, viewport: { width, height } })
            const { port, driver } = agentPhone(android, app.package, app.clear, signal)
            return begin(port, driver, null)
          })
        : this.withBrowser(target, session.controller, (port) => begin(port, new Driver(port), port)))
      const { testIds, bugs, doubts, turns } = session.state
      const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`
      const left = [count(testIds.length, 'teste', 'testes'), count(bugs, 'bug', 'bugs'), count(doubts, 'dúvida', 'dúvidas')]
      const out = this.leftOut(session)
      this.add(session, 'fim', `${turns === null ? 'Concluído.' : `Concluído. ${reason}\nDeixou ${left.slice(0, 2).join(', ')} e ${left[2]}.`}${out && `\n${out}`}`)
    } catch (error) {
      failure = signal.aborted ? abortMessage(signal) : [(error as Error).message, this.leftOut(session)].filter(Boolean).join(' ')
      this.add(session, 'erro', failure)
    } finally {
      clearInterval(watching)
      // O navegador embutido continua com a pessoa, que vê tudo.
      if (shared) shared.unseen = null
      this.patch(session, { running: false })
      session.record?.(failure)
      if (!signal.aborted && !session.stopped) this.onEnded(session.state)
    }
  }

  private async loop(context: Context, ask: (prompt: string, fixed: number) => Promise<Answer>, use: ContextUse, { context: extra, docs, site, browser, showWindow }: Pick<AgentOptions, 'context' | 'docs' | 'browser' | 'showWindow'> & { site: string | null },
    /** Null quando este agente já é parte de um pedido dividido. */
    whole: AgentOptions | null): Promise<string> {
    const { session, port, signal, history } = context
    const { goal, mode, app = null } = session.state
    const allowed = new Set([...port.hosts, ...hostsIn(`${goal} ${extra} ${site ?? ''}`)])
    const turns = session.state.turns!
    /** Última rodada, depois do pedido para concluir. */
    let closing = false
    const askedToEnd = 'Você pediu para concluir.'
    /** Cobranças feitas ao agente. Cada uma acontece uma vez só. */
    const asked = new Set<'negativo' | 'teste' | 'senha'>()
    let negative = false
    let badAnswers = 0
    /** O que está salvo só é relido quando muda: um começo igual pode ser reaproveitado pela IA. */
    let known = undefined as { key: string; value: ReturnType<Automation['known']> } | undefined
    const told = new Set<string>()
    const { progress } = context
    let guidance: string | null = null
    let replan = false
    let titled = false
    /** O pedido pode ser dividido nas primeiras respostas. Depois, o agente já está no meio do trabalho. */
    let splitting = whole && !app && asksTeam(goal) ? 2 : 0
    // O que a pessoa pediu na última rodada ainda ganha a sua.
    for (let turn = 0; turn < turns || session.inbox.length > 0 || session.news.length > 0 || (session.state.concluding && !closing); turn++) {
      if (signal.aborted) throw new Cancelled()
      if (closing) return askedToEnd
      await this.waitForMoney(session, signal)
      closing = session.state.concluding
      if (closing) history.push('O usuário pediu para concluir agora. Não faça mais ações. Se o cenário atual já foi verificado, envie "teste" com o nome dele. Responda com "concluido": true.')
      this.patch(session, { turn: Math.min(turn + 1, turns) })
      const page = await this.look(context)
      this.showPreview(session, port)
      this.confirmLogin(context, page)
      for (const text of session.inbox.splice(0)) {
        history.push(`Nova orientação do usuário, que vale mais que o pedido inicial: ${text}`)
        hostsIn(text).forEach((host) => allowed.add(host))
        guidance = text
        replan = true
        progress.restart()
      }
      for (const text of session.news.splice(0)) {
        history.push(text)
        progress.restart()
      }
      const others = whole ? this.sameRequest(session) : []
      if (others.length) splitting = 0
      const key = `${this.store.tests().length} ${session.state.testIds.length} ${allowed.size} ${this.store.doubts().filter(({ answer }) => answer !== null).length}`
      if (known?.key !== key) known = { key, value: this.known(`${goal} ${extra}`, docs, allowed, app) }
      const prompt = buildAgentPrompt({ ...known.value, app, mode, goal, context: extra, site, history, page, failures: port.failures().filter(({ id }) => !context.hidden.has(id)).slice(-15), consoleErrors: port.consoleErrors().filter((text) => !context.hidden.has(text)), turnsLeft: closing ? 1 : Math.max(1, turns - turn), limit: use.limit, focus: focusText({ goal, guidance, viewport: app ? null : session.state.viewport, plan: context.plan, entered: context.entered, others, team: splitting > 0, idle: progress.idle, limits: limitsText(this.store.settings().agentLimits) }) })
      const size = estimateTokens(prompt.text)
      Object.assign(use, { calls: use.calls + 1, largest: Math.max(use.largest, size) })
      for (const [part, tokens] of Object.entries(prompt.parts)) use.parts[part] = (use.parts[part] ?? 0) + tokens
      // Cada tipo de corte é avisado uma vez por execução.
      const fresh = prompt.left.filter((text) => !told.has(text.replace(/^\d+ /, '').replace(/s\b/g, '')))
      if (fresh.length) {
        fresh.forEach((text) => told.add(text.replace(/^\d+ /, '').replace(/s\b/g, '')))
        this.add(session, 'mensagem', `Para caber em ${use.limit.toLocaleString('pt-BR')} tokens por pedido, ficou de fora: ${fresh.join(', ')}.`)
      }
      let plan: AgentTurn
      try {
        plan = parseTurn((await ask(prompt.text, prompt.fixed)).text)
      } catch (error) {
        const reason = (error as Error).message
        if (signal.aborted || !reason.startsWith('resposta') || ++badAnswers > 2) throw error
        history.push(`Sua última resposta foi recusada: ${reason}.`)
        continue
      }
      if (plan.title && !titled) this.patch(session, { title: this.withoutSecrets(context.steps)(maskText(plan.title)) })
      titled = true
      if (plan.message) {
        this.add(session, 'mensagem', plan.message)
        history.push(`Você: ${plan.message}`)
      }
      if (splitting > 0) {
        splitting = plan.team ? 0 : splitting - 1
        if (plan.team) this.split(context, plan.team, whole!, site)
      }
      if (plan.plan && (!context.plan.length || replan)) {
        replan = false
        context.plan = [...context.plan.filter(({ done }) => done), ...plan.plan.map((item) => ({ ...item, done: false }))]
        const lines = plan.plan.map(({ name, technique, negative }, index) => `${index + 1}. ${name}${negative ? ' (negativo)' : ''}${technique && `, ${technique}`}`)
        this.add(session, 'plano', lines.join('\n'))
        history.push(`Plano: ${lines.join('; ')}`)
        this.patch(session, { planned: context.plan.length })
      }
      // Antes das ações: o defeito está na página que o agente acabou de ver.
      for (const bug of plan.bugs) await this.reportBug(context, bug, bug.requestId, defectPlace(page.elements, bug.place))
      const before = context.actions.length
      const failed = await this.act(context, closing ? [] : plan.actions, page, allowed)
      progress.round([signatureOf(page), ...context.actions.slice(before).filter(({ ok }) => ok).map(({ text }) => text), ...plan.bugs.map(({ title }) => title), ...(plan.test ? [`${session.state.testIds.length} ${plan.test.name}`] : [])])
      for (const doubt of plan.doubts ?? []) this.reportDoubt(context, doubt)
      for (const lesson of plan.lessons ?? []) this.takeNote(context, lesson)
      // A orientação que chegou enquanto a IA pensava pode ser a resposta.
      const waits = Boolean(plan.wait) && !failed && !closing && !session.inbox.length
      const ending = plan.done && !waits && !failed && session.inbox.length === 0 && session.news.length === 0
      const covered = mode === 'tarefa' ? [] : this.pointTo(context, plan.covered ?? [])
      if (ending && covered.length && !plan.actions.length && !plan.test) return 'O que foi pedido já existe nos testes salvos, e nada foi refeito.'
      // Parar para pedir uma senha que um teste salvo já tem é retrabalho para a pessoa.
      if ((waits || (ending && /senha|credencia/i.test(plan.message))) && !closing && !plan.test && !asked.has('senha') && !this.pathSoFar(context).some((step) => hasPassword([step]))) {
        const ready = relatedPaths(this.paths(app), `${goal} ${extra}`, allowed).filter(({ steps }) => hasPassword(steps))
        if (ready.length) {
          asked.add('senha')
          history.push(`Não peça a senha ao usuário: ${ready.map(({ id, name }) => `o teste ${id}, "${name}"`).join(' e ')} já a tem. Repita o login com "usar-passos" e continue o pedido.`)
          continue
        }
      }
      if (waits) {
        await this.waitForPerson(context, plan.wait!, app !== null || browser === 'embutido' || showWindow || isOpenBrowser(browser))
        // Esperar a pessoa não gasta o limite de rodadas.
        turn--
        continue
      }
      if (progress.idle >= STOP_AFTER && !ending) {
        // O que os limites barraram já entra no fim da mensagem.
        const barred = new Set([...session.refusals.values()].map(({ refusal }) => refusal.message.replace(/\.$/, '')))
        const last = context.actions.findLast(({ ok, text }) => !ok && !barred.has(text))
        throw new Error(`O agente parou de avançar: as últimas ${STOP_AFTER} rodadas só repetiram telas e ações.${last ? ` O que mais atrapalhou foi: ${last.text}.` : ''} Os testes salvos até aqui continuam valendo. Diga no próximo pedido como passar desse ponto.`)
      }
      if (mode === 'tarefa') {
        if (ending) return 'O agente fez o que foi pedido.'
        continue
      }
      // Um agente que termina sem dizer o nome do cenário ainda deixa o caminho salvo.
      if (!failed && (plan.test || (ending && !session.state.testIds.length))) {
        try {
          this.saveSteps(context, plan.test, mode === 'teste' || plan.test !== null)
          negative ||= plan.test?.negative === true
          finish(context.plan, plan.test?.name ?? '')
          progress.restart()
          // Um login recusado de propósito não serve de começo para os outros cenários.
          if (plan.test?.negative && !context.plan.some(({ done }) => done)) context.entry = undefined
        } catch (error) {
          const reason = (error as Error).message
          const retry = !ending || !asked.has('teste')
          if (ending) asked.add('teste')
          history.push(`${reason} Complete o cenário e envie "teste" de novo.`)
          if (retry) continue
          if (!session.state.testIds.length) throw error
          this.add(session, 'mensagem', `O último cenário ficou de fora. ${reason}`)
        }
        if (!ending) await this.nextScenario(context, allowed)
      }
      if (!ending) continue
      if (closing) return askedToEnd
      if (mode === 'explorar' && !negative && !asked.has('negativo') && turns - turn > 3) {
        asked.add('negativo')
        history.push('Falta um cenário negativo: escolha uma entrada ou um uso que o sistema deve recusar e confirme que ele recusa. Se nada na área pode ser recusado, conclua sem ações e diga o motivo em "mensagem".')
        await this.nextScenario(context, allowed)
        continue
      }
      return mode === 'explorar' ? 'O agente percorreu os cenários que planejou.' : 'O agente percorreu os cenários do pedido.'
    }
    if (closing) return askedToEnd
    const saved = session.state.testIds.length
    // Explorar não tem um fim natural: o limite é o tamanho que a pessoa escolheu.
    if (mode === 'explorar' && saved) return `O limite de ${turns} rodadas chegou.`
    throw new Error(`O agente não concluiu em ${turns} rodadas.${saved ? ` ${saved === 1 ? 'Um teste foi salvo' : `${saved} testes foram salvos`} até aqui.` : ''} Divida o pedido em partes menores.`)
  }

  /** O que a IA precisa saber e que não depende da página. O montador escolhe o que cabe. */
  known(goal: string, docs: number[], hosts = new Set<string>(), app: string | null = null): Omit<PromptInput, 'app' | 'mode' | 'context' | 'site' | 'history' | 'page' | 'failures' | 'consoleErrors' | 'turnsLeft' | 'limit'> {
    const { mask, testStyle, bugTemplate } = this.store.settings()
    const all = this.store.knowledge()
    const chosen = all.filter(({ id }) => docs.includes(id))
    const { tests, methods } = this.reusable(app)
    return {
      goal,
      base: TESTING_KNOWLEDGE,
      docs: chosen.length ? chosen : all,
      doubts: this.store.doubts(),
      methods: mask ? withoutDocuments({ steps: [] }, methods).methods : methods,
      tests: tests.map(({ id, feature, name }) => `${id}. ${feature}: ${name}`),
      related: this.related(goal, hosts, app),
      lessons: this.store.lessons.list(),
      data: this.environmentData(),
      nameRule: testStyle.nameRule,
      reportRule: reportRule(bugTemplate),
      mask,
    }
  }

  /** Caminhos dos testes salvos, nos endereços do ambiente escolhido, como na execução deles. */
  private paths(app: string | null = null): SavedPath[] {
    const { environments, environment } = this.store.settings()
    const known = environments.some(({ name }) => name === environment) ? environment : ''
    const { tests, methods } = this.reusable(app)
    return savedPaths(tests, methods).map((path) => ({ ...path, steps: inEnvironment(path.steps, environments, known) }))
  }

  /** O que já existe perto do pedido, para a IA partir dali. As senhas ficam de fora. */
  private related(goal: string, hosts: Set<string>, app: string | null): Item[] {
    return relatedPaths(this.paths(app), goal, hosts).map((path) => pathItem(path, goal))
  }

  /** Dados que a pessoa cadastrou no ambiente escolhido. O valor de um secreto nunca vai para a IA. */
  environmentData(): string[] {
    const settings = this.store.settings()
    return dataIn(settings, settings.environment)
      .filter(({ value }) => value)
      .map(({ name, value, secret }) => `<${name}>: ${secret ? 'valor secreto, só para campo de senha' : value}`)
  }

  /** Tira as senhas dos testes salvos, dos ambientes e destes passos. */
  withoutSecrets(steps: Step[] = []): (text: string) => string {
    return secretCleaner([{ steps }, ...this.store.tests(), ...this.store.methods()], allData(this.store.settings()))
  }

  /** Guarda na pasta o que o agente aprendeu. Senhas usadas nos testes e nos ambientes saem do texto. */
  takeNote({ session, port, history }: Pick<Context, 'session' | 'port' | 'history'>, lesson: LessonText): string {
    const clean = this.withoutSecrets()
    const safe = (text: string) => maskText(clean(text))
    const text = { title: safe(lesson.title), content: safe(lesson.content) }
    const result = this.store.lessons.learn(text, systemOf(port))
    if (result === 'nova' || result === 'atualizada') this.add(session, 'mensagem', `${result === 'nova' ? 'Anotei' : 'Atualizei a anotação'}: ${text.title}.`)
    const note = result === 'da-pessoa' ? `A anotação "${text.title}" é da pessoa e não foi alterada.` : `Anotado: ${text.title}`
    history.push(note)
    return note
  }

  /** O que o cenário atual já fez, com os métodos abertos. */
  private pathSoFar({ steps, start }: Context): LeafStep[] {
    const leaves = expandSteps(steps.slice(start), this.store.methods()).steps
    return leaves.slice(Math.max(0, leaves.findIndex(({ action }) => action === 'abrir' || action === 'abrir-app')))
  }

  /** Liga ao agente os testes que já cobrem o pedido. Devolve os que existem. */
  private pointTo({ session, history }: Context, ids: number[]): TestCase[] {
    const listed = this.store.tests().filter(({ id }) => ids.includes(id) && !session.state.testIds.includes(id))
    // O mesmo caminho em outro tamanho de tela é outro teste.
    const found = listed.filter(({ viewport }) => session.state.app || !viewport || screenOf(viewport) === screenOf(session.state.viewport))
    for (const { id, viewport } of listed) {
      const text = `O teste ${id} foi feito em tela de ${viewport && screenOf(viewport)}, e a sua é de ${screenOf(session.state.viewport)}. Ele não cobre o pedido: repita aqui com "usar-passos".`
      if (!found.some((test) => test.id === id) && !history.includes(text)) history.push(text)
    }
    for (const { id, name } of found) {
      const text = `O teste ${id}, "${name}", já cobre este pedido. Ele não foi refeito.`
      if (history.includes(text)) continue
      this.patch(session, { testIds: [...new Set([...session.state.testIds, id])] })
      this.add(session, 'mensagem', text)
      history.push(text)
    }
    return found
  }

  /** Para até a pessoa entrar no sistema. A página não é lida enquanto isso: o que ela digita não vai para a IA. */
  private async waitForPerson(context: Context, what: string, visible: boolean): Promise<void> {
    const { session, port, signal, history } = context
    if (!visible) throw new Error(`O sistema pediu algo que só você pode fazer: ${what} A janela do navegador está oculta. Marque "Abrir também a janela do navegador" nas opções e peça de novo.`)
    const seen = (): (number | string)[] => [...port.failures().map(({ id }) => id), ...port.consoleErrors()]
    const before = new Set(seen())
    this.add(session, 'mensagem', `Esperando você: ${what}`)
    await port.focus?.().catch(() => {})
    port.attend?.(true)
    await new Promise<void>((resolve) => {
      session.resume = resolve
      if (signal.aborted || session.state.concluding) return resolve()
      signal.addEventListener('abort', () => resolve(), { once: true })
      this.patch(session, { waiting: what })
      this.onWaiting(session.state)
    })
    session.resume = null
    port.attend?.(false)
    this.patch(session, { waiting: null })
    if (signal.aborted) throw signal.reason
    for (const item of seen()) if (!before.has(item)) context.hidden.add(item)
    await port.keepSession?.()
    // O caminho até o login não se repete: quem já entrou não vê mais essa tela.
    context.start = context.steps.length
    this.add(session, 'mensagem', 'Continuando do ponto em que você deixou a tela.')
    history.push(`A pessoa terminou e mandou continuar. O que ela fez não faz parte dos cenários, e os passos anteriores ainda não salvos foram descartados. Se a tela já mostra o sistema, comece o cenário com "${session.state.app ? 'abrir-app' : 'abrir'}" e não repita o login. Se ela ainda pede o login, use "aguardar" de novo.`)
  }

  /** Devolve o navegador ao começo, para um cenário não depender do anterior. */
  private async nextScenario(context: Context, allowed: Set<string>, outside = false): Promise<void> {
    const { session, port, driver, history } = context
    context.entered = false
    context.sent = undefined
    // As APIs que a página já usou continuam liberadas depois que a sessão recomeça.
    port.hosts.forEach((host) => allowed.add(host))
    await driver.stopSimulating()
    await port.reset?.()
    driver.restart()
    if (session.state.app) {
      history.push(
        port.reset
          ? 'Novo cenário, com os dados do aplicativo apagados. Comece com "abrir-app".'
          : 'Novo cenário. O aplicativo guarda os dados e o login de antes: se o cenário exige outra situação, saia do sistema antes. Comece com "abrir-app".',
      )
      return
    }
    const next = context.plan.find(({ done }) => !done)
    if (context.entry && !outside && !testsLogin(session.state.goal) && !(next && aboutLogin(next.name)) && (await this.enterAgain(context, context.entry, allowed))) return
    history.push(
      port.reset
        ? 'Novo cenário, em sessão limpa. Comece abrindo a página.'
        : 'Novo cenário. A sessão do navegador continua a mesma: se o cenário exige outra situação, saia do sistema antes. Comece abrindo a página.',
    )
  }

  /** A leitura seguinte diz se o login enviado foi aceito. */
  private confirmLogin(context: Context, page: PageSnapshot): void {
    const { sent, steps, start, history } = context
    if (asksPassword(page)) context.entered = false
    else if (sent) {
      context.entered = true
      context.entry ??= { steps: sent.steps, url: sent.steps.length === steps.length - start ? page.url : sent.url }
      history.push('Você entrou no sistema. O nome que aparece na tela é o desta conta. Siga para o que foi pedido.')
    }
    context.sent = undefined
  }

  /** Repete o login no começo de um cenário, para a IA seguir direto para o pedido. */
  private async enterAgain(context: Context, entry: Entry, allowed: Set<string>): Promise<boolean> {
    const { session, port, signal, steps, history } = context
    const methods = this.store.methods()
    const line = this.add(session, 'acao', 'entro no sistema para o próximo cenário', 'andamento')
    const place = (url: string) => url.split(/[?#]/)[0]
    const from = steps.length + 1
    try {
      // Sem sessão limpa, a conta continua aberta: basta voltar para onde o login deixou.
      if (!port.reset) await this.perform(context, { action: 'abrir', url: entry.url }).catch((error) => { if (signal.aborted) throw error })
      if (port.reset || place(port.url) !== place(entry.url) || asksPassword(await this.look(context))) {
        for (const leaf of entry.steps.flatMap((step) => expandStep(step, methods))) {
          const actual = context.driver.fill(this.withData(leaf))
          if (!context.limiter.listed) checkHost(actual, port, allowed)
          await this.perform(context, actual, leaf)
        }
        if (asksPassword(await this.look(context))) throw new Error('A tela ainda pede a senha.')
      }
    } catch (error) {
      if (error instanceof LimitRefusal && !signal.aborted) this.refuse(context, error, line)
      else this.update(session, line, { outcome: 'falhou', detail: signal.aborted ? abortMessage(signal) : (error as Error).message })
      if (signal.aborted) throw error
      context.entry = undefined
      history.push(`O login não se repetiu sozinho: ${(error as Error).message}`)
      return false
    }
    steps.push(...entry.steps)
    context.entered = true
    this.update(session, line, { outcome: 'ok' })
    this.showPreview(session, port)
    history.push(`Novo cenário. O login já foi repetido e é o começo dele (passos ${from} a ${steps.length}). Você está dentro do sistema: siga direto para o pedido.`)
    return true
  }

  /** Um passo pode usar um dado do ambiente, que só entra na hora de executar. */
  private withData(leaf: LeafStep): LeafStep {
    const { environments, environment, data } = this.store.settings()
    return resolveSteps({ steps: [leaf] }, environments, environment, data)[0]![0]!
  }

  /** Telas dos agentes em execução que a pessoa abriu com o mesmo pedido. */
  private sameRequest({ state }: Session): Viewport[] {
    const plain = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim()
    return this.sessions.flatMap(({ state: other }) => (other.id !== state.id && other.running && plain(other.goal) === plain(state.goal) ? [other.viewport] : []))
  }

  /** Abre os agentes que a pessoa pediu, cada um com a sua parte e a sua tela. */
  private split({ session, history }: Context, team: TeamPart[], whole: AgentOptions, site: string | null): void {
    const { browser } = whole
    // O embutido e o perfil só atendem um agente por vez.
    const single = browser === 'embutido' || (whole.useProfile && keepsProfile(browser))
    const other = single ? listBrowsers().find(({ id, available }) => available && id !== 'embutido' && !isOpenBrowser(id))?.id : browser
    for (const { screen, goal } of team) {
      try {
        if (!other) throw new Error('Não há outro navegador neste computador. Instale o Chrome ou baixe um em Configurações.')
        const running = this.sessions.filter(({ state }) => state.running).length
        this.startAgent(
          {
            ...whole,
            goal,
            context: `${whole.context}\nVocê faz só a parte acima. Outro agente faz o resto. O pedido completo da pessoa, com os dados de acesso: ${whole.goal}`.trim(),
            browser: other,
            viewport: SCREENS[screen],
            useProfile: false,
            useLogin: whole.useLogin || browser === 'embutido',
          },
          this.place(running),
          { site },
        )
        const text = `Outro agente aberto no ${BROWSER_LABEL[other]}, em tela de ${screen}: ${goal}`
        this.add(session, 'mensagem', text)
        history.push(`${text}. Não faça essa parte.`)
      } catch (error) {
        const text = `Não deu para abrir outro agente em tela de ${screen}. ${(error as Error).message}`
        this.add(session, 'mensagem', text)
        history.push(`${text} Faça o que couber na sua tela e diga na conclusão o que ficou de fora.`)
      }
    }
  }

  /** Executa as ações de uma rodada. Devolve true quando alguma falhou. */
  private async act(context: Context, raws: unknown[], page: PageSnapshot, allowed: Set<string>): Promise<boolean> {
    const { session, port, driver, signal, steps, actions, history } = context
    const app = session.state.app ?? null
    const { tests, methods } = this.reusable(app)
    let { elements } = page
    const screen = signatureOf(page)
    /** Entrar de novo com a conta aberta não acha a tela de login e tira o agente do pedido. */
    const inside = (leaves: LeafStep[]) => {
      const first = leaves.find((leaf) => leaf.action === 'preencher')
      return context.entered && !asksPassword(page) && !(first?.action === 'preencher' && page.elements.some(({ label }) => label === first.target.label))
    }
    /** Executa um passo e o grava no caminho. Devolve false quando ele falhou. */
    const run = async (make: () => { step: Step; saved?: boolean }): Promise<boolean> => {
      let label = 'Ação inválida'
      const entry = this.add(session, 'acao', label, 'andamento')
      /** Passos simples já executados desta ação. */
      const done: LeafStep[] = []
      let allowedByPerson = ''
      try {
        const made = make()
        const { saved } = made
        // Um caminho, como /pedidos, segue da página aberta e fica completo no teste salvo.
        const step = made.step.action === 'abrir' ? { ...made.step, url: fromPage(made.step.url, port.url) } : made.step
        label = describeStep(step)
        this.update(session, entry, { text: label })
        const leaves = expandStep(step, methods)
        if (step.action === 'usar' && usesPassword(step, methods) && inside(leaves)) throw new Error('Você já está dentro do sistema com esta conta, e o login já faz parte do cenário. Siga para o que foi pedido.')
        if (context.progress.hopeless(label, screen)) throw new Error('Isso já falhou duas vezes com a tela igual e não foi repetido. Mude o caminho.')
        const opened = steps.slice(context.start).some(({ action }) => action !== 'simular')
        if (context.start > 0 && !opened && leaves[0]?.action !== (app ? 'abrir-app' : 'abrir') && step.action !== 'simular') {
          throw new Error(`Cada cenário começa abrindo ${app ? 'o aplicativo' : 'a página'}, para rodar sozinho depois.`)
        }
        for (const [part, leaf] of leaves.entries()) {
          if (!saved) checkSecretUse(leaf, [...allData(this.store.settings()), ...driver.secretsKept()])
          const actual = context.driver.fill(this.withData(leaf))
          if (app) checkApp(actual, app)
          else if (!context.limiter.listed) checkHost(actual, port, allowed)
          try {
            await this.perform(context, actual, leaf)
            if (context.limiter.used) allowedByPerson = context.limiter.used
          } catch (error) {
            if (step.action !== 'usar' || signal.aborted || error instanceof LimitRefusal) throw error
            const open = leaf.action === 'preencher' && usesPassword(step, methods) && /não foi encontrado/.test((error as Error).message)
            throw new Error(`No passo ${part + 1} do fluxo, ${describeStep(leaf)}: ${(error as Error).message}${open ? ' O sistema pode já estar com a conta aberta. Se a tela mostra o sistema, siga dela para o pedido, sem entrar de novo.' : ''}`)
          }
          done.push(leaf)
        }
        steps.push(step)
        if (isLogout(step)) context.entered = false
        const path = steps.slice(context.start)
        if (!app && !context.entered && !context.sent && /^(clicar|tecla)$/.test(leaves.at(-1)!.action) && isLogin(path, methods)) context.sent = { steps: path, url: port.url }
        actions.push({ text: label, ok: true })
        history.push(`Feito: ${label} [passo ${steps.length}]`)
        const what = /^(clicar|tocar)$/.test(step.action) ? `Clicou em "${allowedByPerson}"` : label[0]!.toUpperCase() + label.slice(1)
        this.update(session, entry, { outcome: 'ok', ...(allowedByPerson && { text: `${what}, liberado por você.` }) })
        this.showPreview(session, port)
        return true
      } catch (error) {
        if (error instanceof LimitRefusal && !signal.aborted) {
          // Não conta como falha da tela: a mensagem repetida esconderia a regra.
          steps.push(...done)
          this.refuse(context, error, entry)
          if (done.length) history.push(`Os ${done.length} primeiros passos do fluxo foram feitos.`)
          return false
        }
        const detail = signal.aborted ? abortMessage(signal) : driver.hide((error as Error).message)
        this.update(session, entry, { outcome: 'falhou', detail })
        if (signal.aborted) throw error
        context.progress.failed(label, screen)
        // O que um método fez antes de parar aconteceu na página, então faz parte do caminho.
        steps.push(...done)
        actions.push({ text: label, ok: false })
        history.push(`Falhou: ${label}. ${detail}${done.length ? ` Os ${done.length} primeiros passos do fluxo foram feitos.` : ''}`)
        return false
      }
    }
    for (const raw of raws) {
      const action = (raw as { acao?: unknown } | null)?.acao
      if (action === 'novo-cenario') {
        context.start = steps.length
        await this.nextScenario(context, allowed, (raw as { sem_login?: unknown }).sem_login === true)
        elements = []
        continue
      }
      if (app && action === 'rolar') {
        const down = (raw as { sentido?: unknown }).sentido !== 'cima'
        const text = `rolo a tela para ${down ? 'baixo' : 'cima'}`
        const entry = this.add(session, 'acao', text, 'andamento')
        const moved = await driver.scroll!(down).catch((error: Error) => {
          this.update(session, entry, { outcome: 'falhou', detail: signal.aborted ? abortMessage(signal) : error.message })
          throw error
        })
        this.update(session, entry, { outcome: 'ok', detail: moved ? null : 'A tela já estava no fim.' })
        context.scrolled ||= moved
        history.push(moved ? `Feito: ${text}` : `A tela não rola mais para ${down ? 'baixo' : 'cima'}.`)
        // A lista de elementos era da parte de antes.
        return false
      }
      if (action === 'usar-passos') {
        const { teste, do_passo: from, ao_passo: to } = raw as Record<string, unknown>
        const number = (value: unknown) => (value === undefined || value === null ? null : Number(value))
        let picked: ReturnType<typeof pickPath>
        try {
          picked = pickPath(this.paths(app), Number(teste ?? NaN), number(from), number(to))
        } catch (error) {
          await run(() => { throw error })
          return true
        }
        // Já dentro do sistema, o login do teste salvo é pulado.
        const last = picked.steps.findLastIndex((step) => step.action === 'preencher' && step.secret)
        if (last >= 0 && inside(picked.steps)) {
          const sent = picked.steps.findIndex(({ action }, index) => index > last && (action === 'clicar' || action === 'tecla'))
          picked = { ...picked, steps: sent < 0 ? [] : picked.steps.slice(sent + 1) }
          if (!picked.steps.length) {
            await run(() => { throw new Error('Você já está dentro do sistema com esta conta, e o login já faz parte do cenário. Siga para o que foi pedido.') })
            return true
          }
        }
        // Sem nenhum endereço no pedido, vale o do teste que a própria pessoa salvou.
        const host = openedHost(picked.steps)
        if (host && !allowed.size) allowed.add(host)
        const note = `Repito ${picked.steps.length === 1 ? '1 passo' : `${picked.steps.length} passos`} do teste ${picked.path.id}, "${picked.path.name}".`
        this.add(session, 'mensagem', note)
        history.push(note)
        for (const step of picked.steps) if (!(await run(() => ({ step, saved: true })))) return true
        // A lista de elementos era da página de antes.
        elements = []
        continue
      }
      if (context.scrolled) {
        // O teste salvo precisa rolar até o mesmo elemento antes de usá-lo.
        const target = scrolledTo(raw, elements)
        if (target && !(await run(() => ({ step: { action: 'rolar-ate', target }, saved: true })))) return true
        context.scrolled = false
      }
      const ok = await run(() => {
        // Uma senha já usada nesta execução vale como a de um teste salvo.
        const step = toStep(raw, elements, methods, [...tests, { steps }], app)
        if (step.action !== 'preencher' || !step.secret || !isBlankPassword(step.value, allData(this.store.settings()).map(({ name }) => name))) return { step }
        return { step: { ...step, value: savedPassword(this.paths(app), step.target, this.pathSoFar(context), systemOf(port)) }, saved: true }
      })
      if (!ok) return true
    }
    this.hintReuse(context)
    return false
  }

  /** Avisa uma vez que o caminho feito passo a passo já está em um teste salvo. */
  private hintReuse(context: Context): void {
    const done = this.pathSoFar(context)
    const path = samePathSoFar(this.paths(context.session.state.app), done)
    if (!path) return
    const start = `O que você fez até aqui é igual ao começo do teste ${path.id}`
    if (context.history.some((line) => line.startsWith(start) || line.includes(`do teste ${path.id}, "`))) return
    context.history.push(`${start}, "${path.name}". Se o seu cenário segue o mesmo caminho, use "usar-passos" com "do_passo": ${done.length + 1}. Se ele é o mesmo cenário, não refaça: responda com "ja_existe".`)
  }

  /** Salva o cenário atual e começa outro. Um cenário igual a um teste salvo só aponta para ele. */
  private saveSteps(context: Context, named: AgentScenario | null, needsCheck: boolean): TestCase {
    const { session, steps } = context
    const { title, viewport, mode } = session.state
    const before = this.store.methods()
    const opens = (step: Step) => ['abrir', 'abrir-app'].includes(expandStep(step, before)[0]?.action ?? '')
    let first = steps.findIndex((step, index) => index >= context.start && opens(step))
    // Uma simulação feita antes de abrir faz parte do cenário.
    while (first > context.start && steps[first - 1]!.action === 'simular') first--
    // Sem um endereço inicial o teste dependeria da página em que o usuário estava.
    const path = first < 0 ? [] : steps.slice(first)
    const leaves = expandSteps(path, before).steps
    if (leaves.length < 2) throw new Error('Nenhum teste foi salvo: o agente não percorreu um caminho completo.')
    if (needsCheck && !leaves.some(isCheck)) {
      throw new Error('Nenhum teste foi salvo: o agente não verificou nenhum resultado.')
    }
    for (const proposal of named?.methods ?? []) this.propose(context, proposal, first)
    const useful = reuseMethods(this.screens.adopt(path), this.store.methods())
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
    // Na IDE, quem coordena é outro programa, e o caminho segue sendo um só.
    if (mode !== 'tarefa') context.start = steps.length
    const covers = matchRules(this.store.knowledge(), named?.rules ?? [])
    const keep = (saved: TestCase, text: string): TestCase => {
      const test = covers.length ? this.store.updateTest(saved.id, { covers: addCovers(saved.covers ?? [], covers) }) : saved
      this.patch(session, { testIds: [...new Set([...session.state.testIds, test.id])] })
      this.add(session, 'mensagem', text)
      context.history.push(text)
      return test
    }
    const same = this.sameTest({ ...scenario, viewport })
    if (same) return keep(same, `O teste ${same.id}, "${same.name}", já cobre este cenário. Nenhum outro foi criado.`)
    const used = [...new Set(scenario.steps.flatMap((step) => (step.action === 'usar' ? [step.method] : [])))]
    const test = this.store.addTest({
      feature: named?.feature || 'Sem funcionalidade definida',
      name: named?.name || title.slice(0, 100),
      ...scenario,
      viewport,
      tags: this.store.settings().testStyle.tags,
    })
    return keep(test, `Teste ${test.id} salvo: ${test.name}.${used.length ? ` Usa ${used.map((name) => `"${name}"`).join(', ')}.` : ''}${note}`)
  }

  /** Teste salvo que faz exatamente o mesmo, na mesma tela. */
  private sameTest(scenario: Pick<TestCase, 'steps' | 'examples' | 'viewport'>): TestCase | undefined {
    const methods = this.store.methods()
    // Um teste de aplicativo é o mesmo em qualquer aparelho.
    const key = ({ steps, examples, viewport }: typeof scenario) => JSON.stringify([examples ?? null, !isAppTest({ steps }, methods) && viewport && [viewport.width, viewport.height]])
    const wanted = expandSteps(scenario.steps, methods).steps
    return this.store.tests().find((test) => {
      if (key(test) !== key(scenario)) return false
      const steps = expandSteps(test.steps, methods).steps
      return steps.length === wanted.length && steps.every((step, index) => sameStep(step, wanted[index]!))
    })
  }

  /** Um método que não serve não impede o teste de ser salvo. */
  private propose({ session, steps, history }: Context, { name, from, to, values }: MethodProposal, first: number): void {
    const tell = (text: string) => {
      this.add(session, 'mensagem', text)
      history.push(text)
    }
    try {
      if (from - 1 < first || to > steps.length || from > to) throw new Error('Os passos indicados não fazem parte deste cenário.')
      tell(this.learn(name, steps.slice(from - 1, to), values))
    } catch (error) {
      tell(`O fluxo "${name}" não foi criado. ${(error as Error).message}`)
    }
  }

  private async reportBug({ session, port, history, steps, start }: Context, text: Omit<BugText, 'severity'> & { severity: BugText['severity'] | null }, requestId: number | null, place: string[] | string | undefined): Promise<number | null> {
    if (history.includes(`Defeito relatado: ${text.title}`)) return null
    const known = requestId !== null && port.detail(requestId) ? requestId : undefined
    const { title, description, severity } = text
    const draft = await port.draft(title, known, place)
    const { app } = draft.evidence
    // Os passos dizem "a senha de teste", mas a tela e o registro do fechamento podem repetir o que foi digitado.
    if (app) draft.evidence.app = cleanApp({ ...app, steps: gherkinLines(steps.slice(start)) }, this.withoutSecrets(steps))
    // Um relato incompleto é salvo: perder o defeito seria pior. O bug diz o que falta.
    const settings = this.store.settings()
    const { bugTemplate: model } = settings
    const prefix = titleStart(model.title, titleValues(draft.evidence, settings, this.store.project?.content.name ?? ''))
    const bug = this.store.addBug(
      draft,
      { title: withStart(prefix, title), description, severity: severity ?? model.severity },
      { origin: { run: session.run, name: session.state.title }, missing: missingSections(description, model.sections) },
    )
    history.push(`Defeito relatado: ${title}`)
    this.patch(session, { bugs: session.state.bugs + 1 })
    this.add(session, 'mensagem', `Bug ${bug.id} criado: ${bug.title}`)
    return bug.id
  }

  private reportDoubt({ session, port, history }: Context, doubt: DoubtText): void {
    const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim()
    if (this.store.doubts().some(({ title }) => plain(title) === plain(doubt.title))) return
    this.store.addDoubt(doubt, port.url)
    history.push(`Dúvida registrada: ${doubt.title}`)
    this.patch(session, { doubts: session.state.doubts + 1 })
    this.add(session, 'duvida', `${doubt.title}\nDocumento${doubt.document ? ` (${doubt.document})` : ''}: ${doubt.expected}\nTela: ${doubt.actual}`)
  }

  // ---- Métodos ----

  /** Guarda a sequência como método e a troca nos testes que já a repetiam. Devolve o que contar ao usuário. */
  private learn(name: string, steps: Step[], values: Record<string, string>): string {
    const methods = this.store.methods()
    const known = equivalent(steps, methods)
    if (known) return `O fluxo "${known.name}" já cobre estes passos.`
    const method = createMethod(name, this.screens.adopt(steps), values, methods)
    let changed = 0
    this.store.transaction(() => {
      this.store.addMethod(method)
      for (const test of this.store.tests()) {
        // O resultado de um teste em execução ou que falhou aponta para os passos como estão agora.
        if (this.tests.has(test.id) || (test.lastRun && (!test.lastRun.ok || test.lastRun.firstFailure))) continue
        const next = reuseMethods(test.steps, [...methods, method])
        if (next.length === test.steps.length) continue
        this.store.rewriteSteps({ ...test, steps: next })
        changed++
      }
    })
    return `Fluxo criado: ${method.name}.${changed ? ` ${changed === 1 ? '1 teste salvo repetia' : `${changed} testes salvos repetiam`} estes passos e agora usa${changed === 1 ? '' : 'm'} o fluxo.` : ''}`
  }

  /** Muda o nome ou os passos de um método em todos os testes que o usam. */
  saveMethod(name: string, next: { name: string; steps: LeafStep[] }): Method[] {
    const { method, tests } = this.methodInUse(name)
    const others = this.store.methods().filter((item) => item.name !== name)
    checkDrags(next.steps)
    const edited = { ...editedMethod(method, this.screens.relink(next.steps.map(checkLeaf))), name: checkMethodName(next.name, others) }
    const changed = JSON.stringify(edited.steps) !== JSON.stringify(method.steps)
    this.store.transaction(() => {
      this.store.updateMethod(name, edited)
      for (const test of tests) {
        const steps = test.steps.map((step) => (step.action === 'usar' && step.method === name ? callMethod([edited], edited.name, step.values) : step))
        this.store.rewriteSteps({ ...test, steps })
      }
    })
    // O último resultado era dos passos anteriores.
    if (changed) for (const { id } of tests) this.store.updateTest(id, { lastRun: null })
    return this.store.methods()
  }

  /** Desfaz um método e devolve os passos a cada teste. */
  dissolveMethod(name: string): Method[] {
    const { method, tests } = this.methodInUse(name)
    this.store.transaction(() => {
      for (const test of tests) this.store.rewriteSteps(openMethods(test, [method]))
      this.store.deleteMethod(name)
    })
    return this.store.methods()
  }

  private methodInUse(name: string): { method: Method; tests: TestCase[] } {
    if (this.tests.size) throw new Error('Há testes em execução. Espere terminarem para mudar um fluxo.')
    const method = this.store.methods().find((item) => item.name === name)
    if (!method) throw new Error(`O fluxo ${name} não existe mais.`)
    return { method, tests: this.store.tests().filter(({ steps }) => steps.some((step) => step.action === 'usar' && step.method === name)) }
  }

  /** Uma imagem de cada vez: em um sistema lento, os pedidos se acumulariam. */
  private showPreview(session: Session, port: AgentPort): void {
    const { state } = session
    const site = !state.app && URL.canParse(port.url) ? new URL(port.url).origin : ''
    if (site && site !== state.site) this.patch(session, { site })
    if (this.shooting.has(state.id)) return
    this.shooting.add(state.id)
    port
      .preview()
      .then(
        (dataUrl) => this.emit('preview', { agentId: state.id, dataUrl }),
        () => {}, // A página pode navegar ou fechar durante a captura.
      )
      .finally(() => this.shooting.delete(state.id))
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

/** Um campo de senha que a IA deixou em branco, ou em que escreveu o que lê no lugar dela. */
const isBlankPassword = (value: string, data: string[]): boolean => !data.some((name) => value.trim() === `<${name}>`) && (!value.trim() || value.includes(MASK) || /^(<senha>|(a )?senha (de teste|salva|guardada))$/i.test(value.trim()))

/** Um dado secreto digitado em um campo comum apareceria na tela e voltaria para a IA. */
function checkSecretUse(step: LeafStep, data: Datum[]): void {
  if ((step.action === 'preencher' && step.secret) || step.action === 'requisicao') return
  const text = JSON.stringify(step)
  const secret = data.find((item) => item.secret && text.includes(`<${item.name}>`))
  if (secret) throw new Error(`<${secret.name}> é secreto e só pode ir em um campo de senha. Nos outros campos, use o valor escrito no pedido.`)
}

/** Endereço sem parâmetros, que podem trazer dados da sessão. Vazio quando não há site aberto. */
export function pageOnly(url: string): string {
  if (!/^https?:/i.test(url)) return ''
  const { origin, pathname } = new URL(url)
  return origin + pathname
}

/** Finais de domínio aceitos em um endereço escrito sem http. */
const DOMAIN = /\.(?:com|net|org|gov|edu|mil|info|biz|dev|app|cloud|tech|online|site|store|shop|web|page|run|xyz|io|ai|co|me|tv|br|pt|us|uk|ca|au|de|fr|es|it|nl|ch|ar|mx|cl|uy|py|pe|eu|jp|in|cn|local|localhost|internal|intranet|corp|lan|home|test|example)$/

/** Endereços escritos no texto. Um CPF, um valor, um e-mail ou uma frase sem espaço depois do ponto não são servidores. */
export function hostsIn(text: string): string[] {
  // Um arquivo citado no pedido, como regras.pdf, não é um servidor.
  return [...text.matchAll(/(?<![\w@.%+-])(?:https?:\/\/)?(?:localhost|[\w-]+(?:\.[\w-]+)+)(?![\w.%+-]*@)(?::\d+)?(?=(\/\w)?)/gi)].flatMap(([url, path]) => {
    const full = /^https?:/i.test(url) ? url : `http://${url}`
    if (full !== url) {
      const known = /^localhost(?::\d+)?$|^(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?$/i.test(url) || DOMAIN.test(url) || DOMAIN.test(url.toLowerCase()) && url === url.toUpperCase()
      if (!known && !(/[a-z][\w-]*(?::\d+)?$/i.test(url) && (path || /:\d+$/.test(url)))) return []
    }
    return URL.canParse(full) && !/^[^/:]+\.(?:pdf|docx?|md|txt|ya?ml|json|csv|xlsx?|feature|png|jpe?g|[jt]sx?|xml|html?|css|py|log|zip|apk)$/i.test(url) ? [new URL(full).host] : []
  })
}

const fromPage = (url: string, page: string): string => (/^\/(?![\\/])/.test(url.trim()) && /^https?:/i.test(page) ? new URL(page).origin + url.trim() : url)

/** Servidor da página aberta ou pacote do aplicativo. */
const systemOf = ({ url }: AgentPort): string => (URL.canParse(url) ? new URL(url).host : url)

/** O elemento que a ação usa depois de uma rolagem. Um texto conferido vale o elemento que o mostra. */
function scrolledTo(raw: unknown, elements: PageElement[]): StepTarget | null {
  const { acao, ref, valor } = (raw ?? {}) as Record<string, unknown>
  const wanted = String(valor ?? '').trim().toLowerCase()
  const found = acao === 'ver-texto' ? wanted && elements.find(({ label }) => label.toLowerCase().includes(wanted)) : elements[Number(ref ?? NaN)]
  // Só com a posição não há o que procurar rolando.
  return found && !found.selectors[0]!.startsWith('app-caminho=') ? { label: found.label.slice(0, 80), selectors: found.selectors } : null
}

/** No celular, o agente só age no aplicativo escolhido pela pessoa. */
function checkApp(step: LeafStep, app: string): void {
  if (step.action === 'abrir-app' && step.app !== app) throw new Error(`${step.app} não é o aplicativo em teste.`)
  if (!worksInApp(step)) throw new Error('Esta ação não funciona em um aplicativo.')
}

/** O agente só age nos servidores do sistema testado: os do pedido, o da página aberta e as APIs dela. */
function checkHost(step: LeafStep, port: AgentPort, allowed: Set<string>): void {
  if (step.action !== 'abrir' && step.action !== 'requisicao') return
  // A mesma conta do navegador: lido de outro jeito, um endereço sem http passaria por outro servidor.
  const { host } = new URL(step.action === 'abrir' ? normalizeUrl(step.url) : requestUrl(step.url, port.url))
  // APIs chamadas pela página entram na lista conforme aparecem.
  if (step.action === 'requisicao') port.hosts.forEach((item) => allowed.add(item))
  if (!allowed.has(host)) throw new Error(`${host} está fora do sistema testado. Inclua o endereço no pedido para liberar.`)
}
