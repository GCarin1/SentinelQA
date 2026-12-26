import { TagLog, type TagEvent } from '../../shared/analytics'
import { analyze } from '../security'
import type { SecurityReport } from '../../shared/security'
import { randomUUID } from 'node:crypto'
import { axe } from '../axe'
import { nativeImage, net, session, WebContentsView, type BaseWindow, type Debugger, type NativeImage } from 'electron'
import { isApi } from '../../shared/network'
import type {
  ApiCapture,
  ConsoleEntry,
  Draft,
  ElementInfo,
  Evidence,
  Events,
  NetworkDetail,
  NetworkEntry,
  PageState,
  Rect,
  Viewport,
} from '../../shared/types'
import { toIssues, issueText, type AccessibilityIssue, type RawIssue } from '../../shared/accessibility'
import { ruleFor, SIMULATED, simulatedHeaders, type Simulation } from '../../shared/simulate'
import { type Picked, type Recorded } from '../../shared/recording'
import { kindOf, screenName, screenPath, statusFrom, type ElementStatus, type PageElement, type PickedElement } from '../../shared/screens'
import { measureFacts, toMeasures, type RawMeasures } from '../../shared/element-style'
import type { Step } from '../../shared/steps'
import { NETWORK_SPEED, OFFLINE_NOTE } from '../../shared/condition'
import type { NetworkCondition } from '../../shared/preferences'
import { HIGHLIGHT } from '../highlight'
import { BINDING, PICK, RECORDER, RECORDER_WORLD } from '../recorder-script'
import { Consent } from './consent'
import { toLogin, type Login } from './login'
import { DESCRIBE_ELEMENT } from './inspect-element'
import { CLICK_BINDING, CLICK_WORLD, ELEMENT_ACTION, ELEMENT_FRAME, MEASURE_ELEMENT, TARGET_ELEMENT, WAIT_CLICK } from './target-element'
import { cropTo, elementImages, image, outline } from './image'
import { PAGE_TIMEOUT } from '../driver'
import { COUNT_MATCHES, FIND_DEFECT, LOCATE, PAGE_ELEMENTS, type DefectPlace } from '../driver-scripts'
import { DRAG_STEPS, wasInterrupted, hasFailed, isUnseen, headersOf, hostsOf, isData, MAX_BODY, MAX_ENTRIES, dropOldest, inCondition, MAX_RESPONSE, normalizeUrl, requestUrl, STILL, type ApiRequest, type BrowserPort } from './port'

/** Contexto de execução da gravação: o site não enxerga o que roda nele. */
const KEY_CODES: Record<string, number> = { Enter: 13, Tab: 9, Escape: 27, ArrowDown: 40, ArrowUp: 38 }

type Emit = <K extends 'apiCapture' | 'elementAudit' | 'measures' | 'testDraft' | 'page' | 'network' | 'console' | 'draft' | 'simulations' | 'networkCondition' | 'tags'>(event: K, payload: Events[K]) => void

/* Recortes do protocolo DevTools usados aqui. */
interface CdpRequest {
  url: string
  urlFragment?: string
  method: string
  headers: Record<string, string>
  postData?: string
  hasPostData?: boolean
}
interface CdpResponse {
  status: number
  statusText: string
  headers: Record<string, string>
  mimeType: string
}

/** Elemento sob o cursor no clique com o botão direito. */
export interface TargetElement {
  objectId: string
  name: string
  info: ElementInfo
  /** Está em um quadro dentro da página. */
  framed: boolean
}

const SCROLL = '({ x: scrollX, y: scrollY })'
/** Tempo em que as chamadas depois do clique são atribuídas ao elemento. */
const CAPTURE_WINDOW = 3000

interface Capture {
  name: string
  selector: string
  draft: Draft
  phase: ApiCapture['phase']
  /** Muda a cada pedido da pessoa no menu, e não quando uma chamada chega. */
  asked: number
  purpose: ApiCapture['purpose']
  /** Intervalo em que as chamadas contam, em ms. Vazio até o clique. */
  from: number
  until: number
  calls: NetworkDetail[]
  dropped: Set<number>
  timer?: NodeJS.Timeout
}

/** Por que um elemento clicado não pode entrar em um teste. */
type PickProblem = 'quadro' | 'sombra' | 'elemento'
const PICK_PROBLEM: Record<PickProblem, string> = {
  quadro: 'Esse elemento está dentro de um quadro (iframe) da página, e um teste não o alcança.',
  sombra: 'Esse componente é fechado (shadow DOM fechado), e um teste não alcança o que está dentro dele.',
  elemento: 'Não foi possível identificar esse elemento de um jeito que o teste encontre depois.',
}

/** `loaderId` é a página que fez a chamada, e `left` diz que ela já saiu da tela. */
type LiveEntry = NetworkDetail & { requestId: string; loaderId: string; left?: boolean; startedMono: number; mime: string }

/** Uma resposta maior que isto não é lida para mudar um valor. */
const MAX_JSON = 5_000_000

export class SiteBrowser implements BrowserPort {
  view: WebContentsView
  private cleanCount = 0
  /** Onde o site fica, em pontos da janela, e o mesmo lugar em pixels da interface. */
  private area: Rect | null = null
  private place: Rect | null = null
  private zoom = 1
  private custom: Viewport | null
  private inspecting = false
  private collecting = false
  /** Recebe cada elemento clicado enquanto a marcação de vários está ligada. */
  onCollect: (draft: Draft) => void = () => {}
  private loadError: string | null = null
  private network: LiveEntry[] = []
  private tagLog = new TagLog()
  private active = new Map<string, LiveEntry>()
  private logs: ConsoleEntry[] = []
  private nextId = 1
  private flushTimer: NodeJS.Timeout | null = null
  private metricsKey = ''
  /** Na captura para comparar telas, a página fica no tamanho real. */
  private still = false
  private rules: Simulation[] = []
  private condition: NetworkCondition = ''
  /** Chamadas à espera de uma demora simulada, pelo número da rede. */
  private delayed = new Set<string>()
  /** Resposta simulada que a rede ainda não anunciou. */
  private simulated = new Set<string>()
  private automations = 0
  /** O agente parou e a pessoa usa a página. */
  private personHere = false
  private consent: Consent
  /** Sem site aberto, a interface mostra a tela inicial no lugar da camada nativa. */
  private blank = true
  private recording: { scriptId: string; onEvent: (event: Recorded) => void } | null = null
  /** Espera um clique para verificar, em vez de relatar um bug. */
  private capturing: Capture | null = null
  private asked = 0
  /** Relato pronto do elemento medido por último. */
  private measured: Draft | null = null
  /** Contexto do quadro em que a última verificação de acessibilidade foi feita. Null é a própria página. */
  private auditedFrame: number | null = null
  /** Abre o menu de ações do elemento. */
  onElementMenu: (target: TargetElement) => void = () => {}
  /** F1 com o foco dentro do site. */
  onHelp: () => void = () => {}
  /** Quem espera um clique no site. Recebe null quando a espera termina sem ele, e o motivo quando o elemento não serve. */
  private onPick: ((picked: Picked | PickProblem | null) => void) | null = null

  constructor(
    private window: BaseWindow,
    private emit: Emit,
    viewport: Viewport | null,
  ) {
    this.custom = viewport
    this.consent = new Consent(window, () => this.automations === 0 || this.personHere)
    this.view = this.createView('persist:site')
  }

  private createView(name: string): WebContentsView {
    const partition = session.fromPartition(name)
    this.consent.guard(partition)
    const view = new WebContentsView({
      webPreferences: {
        session: partition, sandbox: true, contextIsolation: true, nodeIntegration: false,
        // Um teste continua no ritmo normal com a janela atrás de outra.
        backgroundThrottling: false,
      },
    })
    view.setVisible(false)
    this.window.contentView.addChildView(view)

    const wc = view.webContents
    /** Durante uma sessão limpa, a página da pessoa espera sem mexer na tela. */
    const current = () => this.view === view
    this.consent.watch(wc)
    wc.setWindowOpenHandler(({ url, disposition }) => {
      // Uma janela com tamanho próprio costuma ser de login, e conversa com a página que a abriu.
      const alone = (this.automations > 0 && !this.personHere) || this.recording !== null
      if (disposition === 'new-window' && !alone && current() && /^(https?:|about:blank)/i.test(url)) return this.consent.popup(wc, partition)
      // Sem abas por enquanto: um link de nova janela abre na mesma página.
      if (/^https?:/i.test(url) && current()) void this.navigate(url).catch(() => {})
      return { action: 'deny' }
    })
    wc.on('will-navigate', (event) => {
      if (!/^(https?:|about:blank)/i.test(event.url)) event.preventDefault()
    })
    // As outras teclas são do site. F1 não chega a ele, então também não vira passo de uma gravação.
    wc.on('before-input-event', (event, { type, key, control, alt, shift, meta }) => {
      if (key !== 'F1' || control || alt || shift || meta || !current()) return
      event.preventDefault()
      if (type === 'keyDown') this.onHelp()
    })
    wc.on('context-menu', (_event, { x, y }) => {
      if (!current() || !this.canOpenMenu) return
      this.elementAt(x, y).then(
        (target) => this.canOpenMenu && this.onElementMenu(target),
        (error: Error) => this.log('error', `O menu do elemento não abriu: ${error.message}`, 'SentinelQA'),
      )
    })
    for (const event of ['did-start-loading', 'did-stop-loading', 'did-navigate-in-page', 'page-title-updated'] as const) {
      wc.on(event as 'did-stop-loading', () => current() && this.emitPage())
    }
    wc.on('did-navigate', (_event, url) => {
      if (!current()) return
      if (this.capturing?.phase === 'espera') this.endCapture()
      this.loadError = null
      this.blank = url === 'about:blank'
      this.layout()
      this.emitPage()
    })
    wc.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
      // -3 é navegação cancelada por outra navegação, não uma falha.
      if (!isMainFrame || code === -3 || !current()) return
      this.loadError = `A página não abriu (${description || code}).`
      this.blank = false
      this.layout()
      this.emitPage()
    })
    return view
  }

  async start(): Promise<void> {
    const { view } = this
    const { debugger: cdp } = view.webContents
    cdp.attach('1.3')
    cdp.on('message', (_event, method, params, child) => {
      if (method === 'Target.attachedToTarget') void this.limitChild(cdp, params.sessionId)
      // De um quadro de outro site ou de um worker só interessa a rede dele.
      else if (!child && this.view === view) this.onCdp(method, params)
    })
    await this.view.webContents.loadURL('about:blank')
    for (const domain of ['Page', 'DOM', 'Runtime', 'Log', 'Overlay']) await cdp.sendCommand(`${domain}.enable`)
    await cdp.sendCommand('Network.enable', { maxPostDataSize: MAX_BODY })
    if (this.condition) await this.limit(this.condition)
    this.layout()
  }

  // ---- Navegação ----

  async navigate(input: string): Promise<string> {
    const url = normalizeUrl(input)
    this.loadError = null
    try {
      await this.view.webContents.loadURL(url)
    } catch {
      // A falha chega à interface por did-fail-load.
    }
    return url
  }

  /** A última página pedida não carregou. */
  get failedToOpen(): boolean {
    return this.loadError !== null
  }

  goBack(): void {
    this.view.webContents.navigationHistory.goBack()
  }

  goForward(): void {
    this.view.webContents.navigationHistory.goForward()
  }

  reload(): void {
    this.view.webContents.reload()
  }

  // ---- Viewport ----

  setBounds(place: Rect | null): void {
    this.place = place
    this.fit()
  }

  /** O texto da interface aumenta pelo zoom da janela. O do site continua em 1. */
  setZoom(zoom: number): void {
    if (zoom === this.zoom) return
    this.zoom = zoom
    this.fit()
  }

  private fit(): void {
    const { place, zoom } = this
    this.area = place && { x: place.x * zoom, y: place.y * zoom, width: place.width * zoom, height: place.height * zoom }
    this.layout()
  }

  takeKeyboard(): void {
    this.view.webContents.focus()
  }

  setViewport(viewport: Viewport | null): void {
    if (viewport) {
      const valid = [viewport.width, viewport.height].every((n) => Number.isInteger(n) && n >= 100 && n <= 7680)
      if (!valid) throw new Error('Use medidas entre 100 e 7680 pixels.')
    }
    this.custom = viewport
    this.layout()
  }

  get viewport(): Viewport {
    return this.custom ?? { width: Math.round(this.area?.width ?? 1280), height: Math.round(this.area?.height ?? 720) }
  }

  /** Viewport maior que a área disponível é reduzido na tela, sem mudar o tamanho que a página enxerga. */
  private get scale(): number {
    if (!this.area || !this.custom) return 1
    return Math.min(1, this.area.width / this.custom.width, this.area.height / this.custom.height)
  }

  private layout(): void {
    const shown = !this.blank && !this.loadError && this.area !== null && this.area.width > 0 && this.area.height > 0
    this.view.setVisible(shown || this.automations > 0)
    if (!shown || !this.area) {
      // Fora da tela, mas ainda desenhada: a automação segue enquanto o usuário olha outra página.
      const { viewport } = this
      this.view.setBounds({ x: -viewport.width - 100, y: 0, ...viewport })
      this.applyMetrics(1)
      return
    }
    const { viewport, scale, area } = this
    const width = Math.round(viewport.width * scale)
    const height = Math.round(viewport.height * scale)
    this.view.setBounds({ x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y), width, height })
    this.applyMetrics(scale)
    this.emitPage()
  }

  private applyMetrics(scale: number): void {
    const { viewport } = this
    if (this.still) return
    const key = this.custom ? `${viewport.width}x${viewport.height}@${scale}` : 'livre'
    if (key === this.metricsKey) return
    this.metricsKey = key
    const command = this.custom
      ? this.send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 0, mobile: false, scale })
      : this.send('Emulation.clearDeviceMetricsOverride')
    command.catch(() => (this.metricsKey = ''))
  }

  // ---- Automação ----

  /** A pessoa assume a página no meio do trabalho, ou a devolve. */
  attend(here: boolean): void {
    this.personHere = here
    if (!here) this.consent.closePopups()
  }

  /** Mantém a página ativa durante o trabalho, mesmo que a tela mostre outra coisa. */
  async automate<T>(viewport: Viewport | null, work: () => Promise<T>, network: NetworkCondition = ''): Promise<T> {
    const previous = this.custom
    const { rules, condition } = this
    this.stopWaiting()
    // A escolha de um elemento desviaria os cliques do teste ou do agente.
    if (this.inspecting) await this.setInspecting(false)
    // O que a pessoa simulou na aba Navegador, na API ou na rede, não muda o resultado de um teste.
    await this.simulate([])
    this.automations++
    this.custom = viewport
    this.layout()
    try {
      if (condition || network) await this.setNetwork(network)
      return await work()
    } finally {
      this.automations--
      this.custom = previous
      this.layout()
      await this.simulate(rules).catch(() => {})
      if (condition || this.condition) await this.setNetwork(condition).catch(() => {})
    }
  }

  /** Trabalha em um navegador à parte, sem os cookies nem os dados do usuário, e depois mostra de novo a página dele. */
  async withCleanSession<T>(work: () => Promise<T>): Promise<T> {
    const { view, blank, loadError, network, logs, active } = this
    const clean = this.createView(`sessao-limpa-${++this.cleanCount}`)
    view.setVisible(false)
    Object.assign(this, { view: clean, blank: true, loadError: null, network: [], logs: [], active: new Map(), metricsKey: '' })
    try {
      await this.start()
      this.flush()
      this.emitPage()
      return await work()
    } finally {
      Object.assign(this, { view, blank, loadError, network, logs, active, rules: [], metricsKey: '' })
      if (!this.window.isDestroyed()) this.window.contentView.removeChildView(clean)
      clean.webContents?.close()
      this.layout()
      this.emitPage()
      this.flush()
    }
  }

  get url(): string {
    const url = this.view.webContents.getURL()
    return url === 'about:blank' ? '' : url
  }

  get busy(): boolean {
    if (this.view.webContents.isLoadingMainFrame()) return true
    return [...this.active.values()].some((entry) => isData(entry.type) && !entry.left && !this.delayed.has(entry.requestId))
  }

  get hosts(): Set<string> {
    return hostsOf(this.url, this.network)
  }

  async open(url: string, signal?: AbortSignal, patience = PAGE_TIMEOUT): Promise<void> {
    const { webContents } = this.view
    let late = false
    const stop = () => !webContents.isDestroyed() && webContents.stop()
    const timer = setTimeout(() => {
      late = true
      stop()
    }, patience)
    signal?.addEventListener('abort', stop, { once: true })
    try {
      await this.navigate(url)
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', stop)
    }
    signal?.throwIfAborted()
    if (late) throw new Error(`A página não abriu em ${patience / 1000} segundos.`)
    if (this.loadError) throw new Error(this.condition === 'sem-conexao' ? `${this.loadError} ${OFFLINE_NOTE}` : this.loadError)
  }

  /** Fila do que não pode coincidir: uma captura no meio de um clique faz a página perder o clique. */
  private turn: Promise<unknown> = Promise.resolve()
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.turn.then(work, work)
    // Uma página que ainda não foi desenhada não responde à captura. Ela não pode segurar os cliques.
    this.turn = Promise.race([next.catch(() => {}), new Promise((resolve) => setTimeout(resolve, 8_000))])
    return next
  }

  click(x: number, y: number, count: 1 | 2 = 1): Promise<void> {
    return this.inTurn(async () => {
      const mouse = await this.mouseAt()
      await mouse('mouseMoved', x, y)
      for (let clickCount = 1; clickCount <= count; clickCount++) {
        await mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount })
        await mouse('mouseReleased', x, y, { button: 'left', clickCount })
      }
    })
  }

  hover(x: number, y: number): Promise<void> {
    return this.inTurn(async () => {
      const mouse = await this.mouseAt()
      await mouse('mouseMoved', x, y)
    })
  }

  private held: { x: number; y: number } | null = null
  /** O que a página pôs no arrasto nativo (draggable), quando ela usa um. */
  private dragged: unknown = null

  hold(x: number, y: number): Promise<void> {
    return this.inTurn(async () => {
      const mouse = await this.mouseAt()
      this.dragged = null
      // Sem isto, o arrasto nativo passaria ao sistema operacional e seguiria o mouse da pessoa.
      await this.send('Input.setInterceptDrags', { enabled: true })
      await mouse('mouseMoved', x, y)
      await mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 })
      this.held = { x, y }
    })
  }

  drop(x: number, y: number): Promise<void> {
    return this.inTurn(async () => {
      const from = this.held ?? { x, y }
      this.held = null
      const mouse = await this.mouseAt()
      try {
        // Um salto só não basta: a página reconhece o arrasto pelo caminho do mouse.
        for (let step = 1; step <= DRAG_STEPS && !this.dragged; step++) {
          await mouse('mouseMoved', from.x + ((x - from.x) * step) / DRAG_STEPS, from.y + ((y - from.y) * step) / DRAG_STEPS, { button: 'left', buttons: 1 })
        }
        if (!this.dragged) await mouse('mouseMoved', x, y, { button: 'left', buttons: 1 })
        const data = this.dragged
        if (data) for (const type of ['dragEnter', 'dragOver', 'drop']) await mouse(type, x, y, { data }, 'Input.dispatchDragEvent')
        await mouse('mouseReleased', x, y, { button: 'left', clickCount: 1 })
      } finally {
        this.dragged = null
        await this.send('Input.setInterceptDrags', { enabled: false }).catch(() => {})
      }
    })
  }

  /** O protocolo recebe a posição na tela; a página pode estar reduzida para caber na janela. */
  private async mouseAt() {
    const shown = this.area !== null && this.area.width > 0
    const scale = shown ? this.scale : 1
    // Ao trocar de página, o navegador às vezes perde a redução, e o clique cairia em outro elemento.
    if (shown && this.custom) await this.send('Emulation.setDeviceMetricsOverride', { ...this.viewport, deviceScaleFactor: 0, mobile: false, scale })
    return (type: string, x: number, y: number, extra = {}, method = 'Input.dispatchMouseEvent') => this.send(method, { type, x: x * scale, y: y * scale, ...extra })
  }

  async putFile(path: string): Promise<void> {
    const { result } = (await this.send('Runtime.evaluate', { expression: 'window.__sentinelTarget' })) as { result: { objectId: string } }
    await this.send('DOM.setFileInputFiles', { files: [path], objectId: result.objectId })
  }

  async insertText(text: string): Promise<void> {
    await this.send('Input.insertText', { text })
  }

  async pressKey(key: string): Promise<void> {
    const event = { key, code: key, windowsVirtualKeyCode: KEY_CODES[key] }
    const enter = key === 'Enter'
    await this.send('Input.dispatchKeyEvent', { type: enter ? 'keyDown' : 'rawKeyDown', ...event, ...(enter ? { text: '\r' } : {}) })
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
  }

  // ---- Simulação ----

  get simulations(): Simulation[] {
    return this.rules
  }

  async simulate(rules: Simulation[]): Promise<void> {
    const on = rules.length > 0
    if (on !== this.rules.length > 0) {
      const patterns = ['XHR', 'Fetch'].map((resourceType) => ({ urlPattern: '*', resourceType, requestStage: 'Request' }))
      await (on ? this.send('Fetch.enable', { patterns }) : this.send('Fetch.disable'))
    }
    this.rules = rules
    this.emit('simulations', rules)
  }

  /** Página aberta agora. As chamadas que ela fez trazem o mesmo número. */
  private async currentLoader(): Promise<string> {
    const { frameTree } = (await this.send('Page.getFrameTree')) as { frameTree: { frame: { loaderId: string } } }
    return frameTree.frame.loaderId
  }

  /** Respostas em JSON que a página aberta recebeu com sucesso, da mais nova para a mais antiga. O corpo vem inteiro, sem o corte da lista de rede. */
  async jsonResponses(): Promise<{ entry: NetworkDetail; body: unknown }[]> {
    const loader = await this.currentLoader()
    const found: { entry: NetworkDetail; body: unknown }[] = []
    for (const entry of this.network.toReversed()) {
      if (entry.loaderId !== loader || !isData(entry.type) || !entry.responseBody || entry.status === null || entry.status >= 300) continue
      try {
        let text = entry.responseBody
        if (text.length === MAX_BODY) text = ((await this.send('Network.getResponseBody', { requestId: entry.requestId })) as { body: string }).body
        const body: unknown = text.length > MAX_JSON ? null : JSON.parse(text)
        if (typeof body === 'object' && body !== null) found.push({ entry, body })
      } catch {
        // Não é JSON, ou o corpo já saiu da memória do navegador.
      }
    }
    return found
  }

  /**
   * Recarrega e espera a página repetir a chamada simulada. False quando ela não a repete sozinha.
   * Uma página aberta por um formulário enviado não é recarregada, para não enviá-lo de novo.
   */
  async replay(rule: Simulation, patience: number): Promise<boolean> {
    const before = await this.currentLoader()
    if (this.network.some((entry) => entry.loaderId === before && /^document$/i.test(entry.type) && entry.method !== 'GET')) return false
    this.reload()
    const end = Date.now() + patience
    while (Date.now() < end) {
      await new Promise((resolve) => setTimeout(resolve, 100))
      if (this.network.some((entry) => entry.simulated && entry.loaderId !== before && entry.durationMs !== null && ruleFor([rule], entry.method, entry.url))) return true
    }
    return false
  }

  // ---- Condição da rede ----

  get networkCondition(): NetworkCondition {
    return this.condition
  }

  async setNetwork(condition: NetworkCondition): Promise<void> {
    const before = this.condition
    this.condition = condition
    try {
      await this.limit(condition)
    } catch {
      this.condition = before
      await this.limit(before).catch(() => {})
      throw new Error('A condição de rede não foi aplicada. Tente de novo.')
    } finally {
      this.emit('networkCondition', this.condition)
    }
  }

  private async limit(condition: NetworkCondition): Promise<void> {
    // Um quadro de outro site e um worker têm rede própria: cada um recebe a condição ao aparecer, e desligar isto a tira deles.
    await this.send('Target.setAutoAttach', { autoAttach: false, waitForDebuggerOnStart: false, flatten: true })
    await this.send('Network.emulateNetworkConditions', NETWORK_SPEED[condition])
    if (condition) await this.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true })
  }

  /** O alvo pode sumir no meio, e aí não há o que limitar. */
  private async limitChild(cdp: Debugger, session: string): Promise<void> {
    const { offline, ...speed } = NETWORK_SPEED[this.condition]
    try {
      await cdp.sendCommand('Network.enable', {}, session)
      await cdp.sendCommand('Network.emulateNetworkConditions', { offline, ...speed }, session)
      await cdp.sendCommand('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, session)
    } catch {
      // Um worker não aceita o comando geral, só o que separa por endereço.
      const rules = { offline, matchedNetworkConditions: [{ urlPattern: '', offline, ...speed }] }
      await cdp.sendCommand('Network.emulateNetworkConditionsByRule', rules, session).catch(() => {})
    }
  }

  private async onPaused({ requestId, networkId, request }: { requestId: string; networkId?: string; request: CdpRequest }): Promise<void> {
    const header = (name: string) => Object.entries(request.headers).find(([key]) => key.toLowerCase() === name)?.[1]
    const origin = header('origin')
    // Antes de uma chamada a outro servidor, o navegador pergunta se pode. A resposta simulada também libera.
    const asked = request.method === 'OPTIONS' ? header('access-control-request-method') : undefined
    const rule = ruleFor(this.rules, asked ?? request.method, request.url)
    const next = () => this.send('Fetch.continueRequest', { requestId })
    if (!rule) return void (await next())
    const id = networkId ?? ''
    if (!asked) this.mark(id)
    if (rule.effect === 'sem-conexao') return void (await this.send('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' }))
    if (rule.effect === 'lenta') {
      if (asked) return void (await next())
      this.delayed.add(id)
      await new Promise((resolve) => setTimeout(resolve, (rule.seconds ?? 0) * 1000))
      this.delayed.delete(id)
      return void (await next())
    }
    const allow = { 'Access-Control-Allow-Methods': '*', 'Access-Control-Allow-Headers': header('access-control-request-headers') ?? '*' }
    const headers = { ...simulatedHeaders(rule.body, origin), ...(asked ? { ...allow, 'Access-Control-Allow-Methods': asked } : {}) }
    await this.send('Fetch.fulfillRequest', {
      requestId,
      responseCode: asked ? 204 : rule.status,
      responseHeaders: Object.entries(headers).map(([name, value]) => ({ name, value })),
      ...(rule.body && !asked ? { body: Buffer.from(rule.body).toString('base64') } : {}),
    })
  }

  /** A rede e a simulação avisam em qualquer ordem. */
  private mark(id: string): void {
    const entry = this.active.get(id)
    if (entry) entry.simulated = true
    else this.simulated.add(id)
  }

  // ---- Acessibilidade ----

  /** Roda separado do site, que não enxerga a verificação nem a atrapalha. */
  async checkAccessibility(): Promise<AccessibilityIssue[]> {
    if (!this.url) throw new Error('Abra uma página antes de verificar a acessibilidade.')
    const issues = await this.audit(await this.isolatedWorld(await this.mainFrame()), 'document')
    this.auditedFrame = null
    return issues
  }

  /** Só o elemento e o que está dentro dele. */
  async auditElement({ objectId, name, framed }: TargetElement): Promise<void> {
    this.checkMenu()
    const { url } = this
    const { result } = (await this.send('Runtime.callFunctionOn', { objectId, functionDeclaration: 'function () { return this.ownerDocument.documentElement }' })) as { result: { objectId: string } }
    const { node: page } = (await this.send('DOM.describeNode', { objectId: result.objectId })) as { node: { frameId?: string } }
    const contextId = await this.isolatedWorld((framed && page.frameId) || (await this.mainFrame()))
    const { node } = (await this.send('DOM.describeNode', { objectId })) as { node: { backendNodeId: number } }
    const { object } = (await this.send('DOM.resolveNode', { backendNodeId: node.backendNodeId, executionContextId: contextId })) as { object: { objectId: string } }
    await this.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function () { globalThis.sentinelAlvo = this }' })
    const issues = await this.audit(contextId, 'sentinelAlvo')
    this.auditedFrame = framed ? contextId : null
    this.emit('elementAudit', { element: name, url, issues })
  }

  // ---- Segurança ----

  async checkSecurity(): Promise<SecurityReport> {
    if (!this.url) throw new Error('Abra uma página antes de analisar a segurança.')
    return analyze({
      evaluate: (expression) => this.evaluate(expression),
      network: this.network,
      cookies: async (url) =>
        (await this.view.webContents.session.cookies.get({ url })).map(({ name, secure = false, httpOnly = false, sameSite }) => ({ name, secure, httpOnly, sameSite })),
      script: async (entry) => {
        const { body, base64Encoded } = (await this.send('Network.getResponseBody', { requestId: (entry as { requestId?: string }).requestId })) as { body: string; base64Encoded: boolean }
        return base64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body
      },
    })
  }

  private async mainFrame(): Promise<string> {
    const { frameTree } = (await this.send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } }
    return frameTree.frame.id
  }

  private async isolatedWorld(frameId: string): Promise<number> {
    const { executionContextId } = (await this.send('Page.createIsolatedWorld', { frameId, worldName: 'sentinel-acessibilidade' })) as { executionContextId: number }
    return executionContextId
  }

  private async audit(contextId: number, scope: string): Promise<AccessibilityIssue[]> {
    const run = async (expression: string) => {
      const { result, exceptionDetails } = (await this.send('Runtime.evaluate', { expression, contextId, awaitPromise: true, returnByValue: true })) as { result: { value: unknown }; exceptionDetails?: { exception?: { description?: string }; text: string } }
      if (exceptionDetails) throw new Error(`A verificação não terminou: ${exceptionDetails.exception?.description?.split('\n')[0] ?? exceptionDetails.text}`)
      return result.value
    }
    const { source, locale } = axe()
    await run(`${source};void 0`)
    // Um quadro só: a verificação não entra em iframes.
    return toIssues((await run(`axe.configure({ locale: ${locale} }), axe.run(${scope}, { iframes: false, resultTypes: ['violations'] }).then(({ violations }) => JSON.parse(JSON.stringify(violations)))`)) as RawIssue[])
  }

  /** Um elemento da última verificação, que pode ter sido em um quadro. */
  private async audited(selector: string): Promise<string> {
    const expression = `document.querySelector(${JSON.stringify(selector)})`
    const context = this.auditedFrame === null ? {} : { contextId: this.auditedFrame }
    const { result } = (await this.send('Runtime.evaluate', { expression, ...context }).catch(() => ({ result: {} }))) as { result: { objectId?: string } }
    if (!result.objectId) throw new Error('Este elemento não está mais na página. Verifique de novo.')
    return result.objectId
  }

  async highlight(selector: string): Promise<void> {
    const objectId = await this.audited(selector)
    await this.send('Runtime.callFunctionOn', { objectId, functionDeclaration: "function () { this.scrollIntoView({ block: 'center' }) }" })
    await this.send('Overlay.highlightNode', { objectId, highlightConfig: HIGHLIGHT })
    setTimeout(() => void this.send('Overlay.hideHighlight').catch(() => {}), 2500)
  }

  /** O que dá para guardar em uma tela, na página aberta. */
  async pageElements(): Promise<PageElement[]> {
    this.checkOpen()
    const found = await this.evaluate<{ name: string; kind: string; selectors: string[]; counts: number[] }[]>(PAGE_ELEMENTS)
    return found.map(({ counts, ...element }) => ({ ...element, status: statusFrom(element.selectors, counts) }))
  }

  async checkElements(elements: string[][]): Promise<ElementStatus[]> {
    this.checkOpen()
    const counts = await this.evaluate<number[][]>(COUNT_MATCHES(elements))
    return elements.map((selectors, index) => statusFrom(selectors, counts[index]!))
  }

  /** Destaca o elemento que o teste usaria, ou diz por que ele não foi encontrado. */
  async showElement(selectors: string[]): Promise<void> {
    this.checkOpen()
    const { state, count } = await this.evaluate<{ state: string; count?: number }>(LOCATE(selectors))
    if (state === 'ausente') throw new Error('Nada nesta página corresponde ao elemento. Ele pode estar em outra tela, ou o site mudou.')
    if (state === 'escondido') throw new Error('O elemento existe nesta página, mas está escondido agora.')
    if (state === 'repetido') throw new Error(`Há ${count} elementos iguais nesta página, e o teste não saberia qual usar.`)
    await this.highlightNode('window.__sentinelTarget')
  }

  private checkOpen(): void {
    if (this.blank) throw new Error('Abra o sistema testado na aba Navegador.')
    if (this.automations > 0 && !this.personHere) throw new Error('O navegador embutido está em uso por um teste ou um agente. Espere terminar.')
  }

  private async highlightNode(expression: string): Promise<void> {
    const { result } = (await this.send('Runtime.evaluate', { expression })) as { result: { objectId?: string } }
    if (!result.objectId) return
    await this.send('Overlay.highlightNode', { objectId: result.objectId, highlightConfig: HIGHLIGHT })
    setTimeout(() => void this.send('Overlay.hideHighlight').catch(() => {}), 2500)
  }

  async reportAccessibility(issue: AccessibilityIssue, index: number): Promise<Draft> {
    const node = issue.nodes[index]
    if (!node) throw new Error('Este elemento não está mais na lista. Verifique de novo.')
    return { ...(await this.draftFromElement(await this.audited(node.selector))), title: issue.title, description: issueText(issue, node) }
  }

  async stillShot(ignore: string[]): Promise<Buffer> {
    const { viewport } = this
    // Uma folha adotada não passa pela política de conteúdo do site, que pode recusar um estilo escrito na página.
    const covered = ignore.map((selector) => `${selector} { background: #808080 !important; } ${selector}, ${selector} * { color: transparent !important; } ${selector} * { visibility: hidden !important; }`)
    await this.evaluate(`(() => { const sheet = new CSSStyleSheet(); sheet.replaceSync(${JSON.stringify([STILL, ...covered].join('\n'))}); const roots = [document]; for (const root of roots) for (const el of root.querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot); for (const root of roots) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]; window.__sentinelTela = { sheet, roots }; return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))) })()`)
    this.still = true
    try {
      await this.send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 1, mobile: false, scale: 1 })
      await this.evaluate('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))')
      const { data } = (await this.send('Page.captureScreenshot', { format: 'png' })) as { data: string }
      return Buffer.from(data, 'base64')
    } finally {
      this.still = false
      this.metricsKey = ''
      this.layout()
      await this.evaluate('(() => { const { sheet, roots } = window.__sentinelTela; for (const root of roots) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((item) => item !== sheet); delete window.__sentinelTela })()').catch(() => {})
    }
  }

  async screenshot(): Promise<Buffer> {
    return (await this.capture()).toJPEG(80)
  }

  async preview(): Promise<string> {
    if (this.blank) throw new Error('Nenhuma página aberta.')
    const shot = await this.capture()
    return `data:image/jpeg;base64,${shot.resize({ width: 640 }).toJPEG(70).toString('base64')}`
  }

  async evaluate<T>(expression: string): Promise<T> {
    const { result, exceptionDetails } = (await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })) as { result: { value: T }; exceptionDetails?: { text: string } }
    if (exceptionDetails) throw new Error(`Falha ao ler a página: ${exceptionDetails.text}`)
    return result.value
  }

  /** Requisição direta com os cookies da sessão do site testado. */
  async leave(): Promise<void> {
    const { navigationHistory } = this.view.webContents
    if (navigationHistory.canGoBack()) navigationHistory.goBack()
  }

  /** O `fetch` da sessão segue os redirecionamentos sem dizer para onde. */
  private fetchChecking(call: ApiRequest, url: string, signal: AbortSignal, follow: (url: string) => void): Promise<{ status: number; body: string }> {
    return new Promise((resolve, reject) => {
      const { method, body } = call
      const request = net.request({ method, url, session: this.view.webContents.session, credentials: 'include', useSessionCookies: true, redirect: 'manual' })
      const stop = (error: Error) => {
        reject(error)
        request.abort()
      }
      signal.addEventListener('abort', () => stop(signal.reason as Error), { once: true })
      if (signal.aborted) return stop(signal.reason as Error)
      for (const [name, value] of Object.entries(headersOf(call))) request.setHeader(name, value)
      request.on('redirect', (_status, _method, next) => {
        try {
          follow(next)
          request.followRedirect()
        } catch (error) {
          stop(error as Error)
        }
      })
      request.on('error', reject)
      request.on('response', (response) => {
        const parts: Buffer[] = []
        let size = 0
        response.on('data', (part) => {
          if (size < MAX_RESPONSE) parts.push(part)
          size += part.length
        })
        response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(parts).toString('utf8').slice(0, MAX_RESPONSE) }))
        response.on('error', reject)
      })
      request.end(body)
    })
  }

  async fetch(request: ApiRequest, signal: AbortSignal, patience = PAGE_TIMEOUT, follow?: (url: string) => void): Promise<{ status: number; body: string }> {
    const { url, method, body } = request
    return inCondition(this.condition, signal, patience, async () => {
      if (follow) return this.fetchChecking(request, requestUrl(url, this.url), AbortSignal.any([signal, AbortSignal.timeout(patience)]), follow)
      const response = await this.view.webContents.session.fetch(requestUrl(url, this.url), {
        method,
        credentials: 'include',
        signal: AbortSignal.any([signal, AbortSignal.timeout(patience)]),
        headers: headersOf(request),
        ...(body ? { body } : {}),
      })
      return { status: response.status, body: (await response.text()).slice(0, MAX_RESPONSE) }
    })
  }

  tags(since: number): TagEvent[] {
    return this.tagLog.list(since)
  }

  unseen: BrowserPort['unseen'] = null
  /** Endereço aberto quando cada chamada ou aviso aconteceu. */
  private pageOf = new WeakMap<object, string>()

  failures(): NetworkDetail[] {
    return this.network.filter((entry) => hasFailed(entry) && !isUnseen(this.unseen, this.pageOf.get(entry) ?? '', entry))
  }

  consoleErrors(): string[] {
    return this.logs
      .filter((log) => log.level === 'error' && !isUnseen(this.unseen, this.pageOf.get(log) ?? ''))
      .slice(-10)
      .map((log) => log.text)
  }

  async draft(title: string, requestId?: number, place?: DefectPlace): Promise<Draft> {
    const element = place && (await this.evaluate<ElementInfo | null>(FIND_DEFECT(place)))
    if (element) {
      const request = requestId === undefined ? null : this.detail(requestId)
      return { id: randomUUID(), title, evidence: { ...this.evidence(), element, request: request && { ...request } }, images: elementImages(await this.capture(), element.box, this.viewport.width) }
    }
    if (requestId !== undefined) return { ...(await this.draftFromRequest(requestId)), title }
    return {
      id: randomUUID(),
      title,
      evidence: this.evidence(),
      images: [image('pagina.png', 'Página no momento do relato', await this.capture())],
    }
  }

  /** Cookies de todos os sites e o armazenamento local da página aberta. */
  async login(): Promise<Login> {
    const cookies = await this.view.webContents.session.cookies.get({})
    // Páginas sem origem própria negam o acesso ao armazenamento.
    const storage = this.url ? await this.evaluate<Record<string, string>>('({ ...localStorage })').catch(() => ({})) : {}
    return toLogin(cookies, this.url, storage)
  }

  // ---- Gravação ----

  async startCapture(onEvent: (event: Recorded) => void): Promise<void> {
    this.endCapture()
    await this.setInspecting(false)
    await this.send('Runtime.addBinding', { name: BINDING, executionContextName: RECORDER_WORLD })
    const { identifier } = (await this.send('Page.addScriptToEvaluateOnNewDocument', {
      source: RECORDER,
      worldName: RECORDER_WORLD,
      runImmediately: true,
    })) as { identifier: string }
    this.recording = { scriptId: identifier, onEvent }
  }

  async stopCapture(): Promise<void> {
    const identifier = this.recording?.scriptId
    this.recording = null
    await this.setInspecting(false)
    if (identifier) await this.send('Page.removeScriptToEvaluateOnNewDocument', { identifier })
    await this.send('Runtime.removeBinding', { name: BINDING })
  }

  async pickElement(onPick: (picked: Picked) => void): Promise<void> {
    await this.waitPick((picked) => {
      if (typeof picked === 'string') this.recording?.onEvent({ type: 'aviso', reason: picked })
      else if (picked) onPick(picked)
    })
  }

  /** O próximo elemento clicado, com a tela dele e o jeito de achá-lo. */
  async pickOnce(): Promise<PickedElement | null> {
    this.checkOpen()
    if (this.recording) throw new Error('Termine a gravação antes de escolher um elemento.')
    const picked = await new Promise<Picked | PickProblem | null>((resolve, reject) => void this.waitPick(resolve).catch(reject))
    if (!picked) return null
    if (typeof picked === 'string') throw new Error(PICK_PROBLEM[picked])
    const { label: name, selectors } = picked.target
    if (!selectors.length) throw new Error(PICK_PROBLEM.elemento)
    const [status] = await this.checkElements([selectors])
    return { url: screenPath(this.url), screen: screenName(this.url), element: { name, kind: kindOf(selectors), selectors, status: status! } }
  }

  private async waitPick(onPick: NonNullable<SiteBrowser['onPick']>): Promise<void> {
    await this.setInspecting(true)
    this.onPick = onPick
  }

  // ---- Inspeção e evidências ----

  async setInspecting(on: boolean): Promise<void> {
    if (on) this.stopWaiting()
    this.inspecting = on
    this.collecting = false
    const { onPick } = this
    this.onPick = null
    onPick?.(null)
    await this.send('Overlay.setInspectMode', {
      mode: on ? 'searchForNode' : 'none',
      highlightConfig: HIGHLIGHT,
    })
    this.emitPage()
  }

  /** Cada clique guarda um elemento, até a pessoa desligar. */
  async setCollecting(on: boolean): Promise<void> {
    if (on) {
      this.checkOpen()
      if (this.recording || this.automations) throw new Error('O navegador embutido está em uso por um teste, um agente ou uma gravação. Espere terminar.')
    }
    await this.setInspecting(on)
    this.collecting = on
    this.emitPage()
  }

  private async collect(backendNodeId: number): Promise<void> {
    // Entre um elemento e outro a escolha fica desligada para a captura, e um clique não pode chegar ao site.
    await this.send('Input.setIgnoreInputEvents', { ignore: true })
    try {
      await this.send('Overlay.setInspectMode', { mode: 'none', highlightConfig: HIGHLIGHT })
      await this.send('Overlay.hideHighlight')
      const { object } = (await this.send('DOM.resolveNode', { backendNodeId })) as { object: { objectId: string } }
      this.onCollect(await this.draftFromElement(object.objectId))
    } finally {
      if (this.collecting) await this.send('Overlay.setInspectMode', { mode: 'searchForNode', highlightConfig: HIGHLIGHT })
      await this.send('Input.setIgnoreInputEvents', { ignore: false })
    }
  }

  private async onNodePicked(backendNodeId: number): Promise<void> {
    if (this.collecting) return this.collect(backendNodeId)
    const { onPick } = this
    this.onPick = null
    await this.setInspecting(false)
    await this.send('Overlay.hideHighlight')
    const { object } = (await this.send('DOM.resolveNode', { backendNodeId })) as { object: { objectId: string } }
    if (onPick) {
      const { result } = (await this.send('Runtime.callFunctionOn', {
        objectId: object.objectId,
        functionDeclaration: PICK,
        returnByValue: true,
      })) as { result: { value: Picked | PickProblem } }
      return onPick(result.value)
    }
    this.emit('draft', await this.draftFromElement(object.objectId))
  }

  private async draftFromElement(objectId: string): Promise<Draft> {
    const { result } = (await this.send('Runtime.callFunctionOn', {
      objectId,
      functionDeclaration: DESCRIBE_ELEMENT,
      returnByValue: true,
    })) as { result: { value?: ElementInfo } }
    if (!result.value) throw new Error('Não foi possível ler o elemento.')
    const { framed } = await this.callOn<{ framed: boolean }>(objectId, ELEMENT_FRAME)
    const element = framed ? { ...result.value, box: await this.boxInPage(objectId) } : result.value
    const shot = await this.capture()
    const images = [
      image('pagina.png', 'Página com o elemento marcado', outline(shot, element.box, this.viewport.width)),
    ]
    const crop = cropTo(shot, element.box, this.viewport.width)
    if (crop) images.push(image('elemento.png', 'Elemento', crop))
    return {
      id: randomUUID(),
      title: `Problema em ${element.text.split('\n')[0]?.slice(0, 50) || element.selector}`,
      evidence: { ...this.evidence(), element },
      images,
    }
  }

  // ---- Menu do elemento ----

  /** O menu espera a vez: gravação, teste, agente e escolha de elemento usam o clique para outra coisa. */
  private get canOpenMenu(): boolean {
    return !this.blank && this.automations === 0 && !this.recording && !this.inspecting
  }

  /** Um teste agendado pode ter começado com o menu aberto. */
  private checkMenu(): void {
    if (!this.canOpenMenu) throw new Error('Espere o teste ou a gravação terminar para usar o menu do elemento.')
  }

  async callOn<T>(objectId: string, functionDeclaration: string): Promise<T> {
    const { result } = (await this.send('Runtime.callFunctionOn', { objectId, functionDeclaration, returnByValue: true })) as { result: { value?: T } }
    if (result.value === undefined) throw new Error('Não foi possível ler o elemento.')
    return result.value
  }

  /** O cursor chega em pontos da janela, onde a página pode estar reduzida. O protocolo conta desde o começo do documento. */
  private async elementAt(x: number, y: number): Promise<TargetElement> {
    const { scale } = this
    const scroll = await this.evaluate<{ x: number; y: number }>(SCROLL)
    const at = { x: Math.round(x / scale + scroll.x), y: Math.round(y / scale + scroll.y), ignorePointerEventsNone: true }
    const { backendNodeId } = (await this.send('DOM.getNodeForLocation', at)) as { backendNodeId: number }
    const { object } = (await this.send('DOM.resolveNode', { backendNodeId })) as { object: { objectId: string } }
    const { result } = (await this.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: TARGET_ELEMENT })) as { result: { objectId?: string } }
    if (!result.objectId) throw new Error('Não foi possível ler o elemento.')
    const info = await this.callOn<ElementInfo>(result.objectId, DESCRIBE_ELEMENT)
    const frame = await this.callOn<{ name: string; framed: boolean }>(result.objectId, ELEMENT_FRAME)
    return {
      objectId: result.objectId,
      name: frame.name || info.selector,
      framed: frame.framed,
      info: frame.framed ? { ...info, box: await this.boxInPage(result.objectId) } : info,
    }
  }

  /** Um quadro mede a partir do próprio canto. O protocolo mede a partir do canto da página, mesmo com o quadro em outra origem. */
  private async boxInPage(objectId: string): Promise<Rect> {
    const { quads } = (await this.send('DOM.getContentQuads', { objectId })) as { quads: number[][] }
    const xs = quads.flatMap((quad) => quad.filter((_, index) => index % 2 === 0))
    const ys = quads.flatMap((quad) => quad.filter((_, index) => index % 2 === 1))
    if (!xs.length) throw new Error('Este elemento não ocupa espaço na tela.')
    const [x, y] = [Math.min(...xs), Math.min(...ys)]
    return { x: Math.round(x), y: Math.round(y), width: Math.round(Math.max(...xs) - x), height: Math.round(Math.max(...ys) - y) }
  }

  /** Só o elemento, mesmo quando uma parte dele está fora da área visível. */
  async elementImage({ info: { box } }: TargetElement): Promise<NativeImage> {
    if (box.width < 1 || box.height < 1) throw new Error('Este elemento não ocupa espaço na tela.')
    const { viewport } = this
    const visible = box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height
    if (visible) {
      const crop = cropTo(await this.capture(), box, viewport.width)
      if (crop) return crop
    }
    const scroll = await this.evaluate<{ x: number; y: number }>(SCROLL)
    const clip = { x: box.x + scroll.x, y: box.y + scroll.y, width: Math.min(box.width, 8000), height: Math.min(box.height, 8000), scale: 1 }
    const { data } = (await this.send('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: true })) as { data: string }
    return nativeImage.createFromBuffer(Buffer.from(data, 'base64'))
  }

  /** Relato com a imagem só do elemento. As chamadas entram quando já foram capturadas para ele. */
  async reportElement(target: TargetElement): Promise<Draft> {
    const { info, name } = target
    return this.withCalls(
      {
        id: randomUUID(),
        title: `Problema em ${name.slice(0, 50)}`,
        evidence: { ...this.evidence(), consoleErrors: [], element: { ...info, text: '', html: '', styles: {} } },
        images: [image('elemento.png', 'Elemento', await this.elementImage(target))],
      },
      this.captured(target),
    )
  }

  /** Chamadas já capturadas para este elemento, nesta página. */
  private captured({ info }: TargetElement): NetworkDetail[] {
    const { capturing } = this
    const mine = capturing?.phase === 'pronto' && capturing.selector === info.selector && capturing.draft.evidence.pageUrl === this.view.webContents.getURL()
    return mine ? capturing.calls : []
  }

  /** Mostra as medidas e guarda o relato para o caso de a pessoa querer abrir um bug. */
  async measure(target: TargetElement): Promise<void> {
    this.checkMenu()
    const raw = await this.callOn<RawMeasures>(target.objectId, MEASURE_ELEMENT)
    const measures = toMeasures(target.framed ? { ...raw, box: target.info.box } : raw, { name: target.name, ...target.info })
    const draft = await this.reportElement(target)
    const facts = measureFacts(measures)
    this.measured = { ...draft, title: `Problema visual em ${target.name.slice(0, 50)}`, description: ['### Medidas e estilos', ...facts.map(([label, value]) => `- ${label}: ${value}`)].join('\n') }
    this.emit('measures', measures)
  }

  reportMeasures(): Draft {
    if (!this.measured) throw new Error('Estas medidas não existem mais. Abra o menu do elemento de novo.')
    return { ...this.measured, id: randomUUID() }
  }

  /** Passos para a pessoa conferir e salvar. Nada é executado. */
  async testFromElement({ objectId }: TargetElement): Promise<void> {
    this.checkMenu()
    const picked = await this.callOn<Picked | PickProblem>(objectId, PICK)
    if (typeof picked === 'string') {
      throw new Error(PICK_PROBLEM[picked])
    }
    const { action, value, secret } = await this.callOn<{ action: '' | 'clicar' | 'preencher' | 'selecionar'; value: string; secret?: boolean }>(objectId, ELEMENT_ACTION)
    const { target } = picked
    const act: Step[] =
      action === 'clicar' ? [{ action, target }]
      : action === 'preencher' ? [{ action, target, value, ...(secret ? { secret } : {}) }]
      : action === 'selecionar' ? [{ action, target, value }]
      : []
    this.emit('testDraft', {
      element: target.label,
      steps: [...this.simulations.map((rule): Step => ({ action: 'simular', ...rule })), { action: 'abrir', url: this.url }, { action: 'ver-elemento', target }, ...act],
    })
  }

  private withCalls(draft: Draft, calls: NetworkDetail[]): Draft {
    if (!calls.length) return draft
    return { ...draft, evidence: { ...draft.evidence, apis: calls.map(plainDetail) } }
  }

  /** Espera a pessoa clicar no elemento e junta as chamadas de API que vierem. O aplicativo nunca clica. */
  async captureApis(target: TargetElement, purpose: ApiCapture['purpose']): Promise<void> {
    this.checkMenu()
    if (target.framed) throw new Error('A captura de APIs não alcança elementos dentro de um quadro da página.')
    if (purpose === 'simular' && this.captured(target).length) {
      Object.assign(this.capturing!, { purpose, asked: ++this.asked })
      return this.emitCapture()
    }
    this.endCapture()
    const draft = await this.reportElement(target)
    const { frameTree } = (await this.send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } }
    const { executionContextId } = (await this.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: CLICK_WORLD })) as { executionContextId: number }
    await this.send('Runtime.addBinding', { name: CLICK_BINDING, executionContextName: CLICK_WORLD })
    const { node } = (await this.send('DOM.describeNode', { objectId: target.objectId })) as { node: { backendNodeId: number } }
    const { object } = (await this.send('DOM.resolveNode', { backendNodeId: node.backendNodeId, executionContextId })) as { object: { objectId: string } }
    this.capturing = { name: target.name, selector: target.info.selector, draft, phase: 'espera', asked: ++this.asked, purpose, from: 0, until: 0, calls: [], dropped: new Set() }
    await this.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: WAIT_CLICK, arguments: [{ value: target.info.selector }] })
    this.emitCapture()
  }

  private onTargetClick({ from, at }: { from: number; at: number }): void {
    const { capturing } = this
    if (capturing?.phase !== 'espera') return
    Object.assign(capturing, { phase: 'escuta', from, until: at + CAPTURE_WINDOW })
    this.collectCalls()
    capturing.timer = setTimeout(() => {
      this.collectCalls()
      capturing.phase = 'pronto'
      this.emitCapture()
    }, at + CAPTURE_WINDOW + 200 - Date.now())
  }

  private collectCalls(): void {
    const { capturing } = this
    if (!capturing) return
    if (capturing.phase === 'escuta') {
      const known = new Set(capturing.calls.map(({ id }) => id))
      capturing.calls.push(
        ...this.network.filter((entry) => {
          const began = Date.parse(entry.startedAt)
          return isApi(entry) && began >= capturing.from && began <= capturing.until && !known.has(entry.id) && !capturing.dropped.has(entry.id)
        }),
      )
    }
    this.emitCapture()
  }

  private emitCapture(): void {
    const { capturing } = this
    this.emit('apiCapture', capturing && { element: capturing.name, phase: capturing.phase, asked: capturing.asked, purpose: capturing.purpose, calls: capturing.calls.map(toEntry) })
  }

  dropCall(id: number): void {
    if (!this.capturing) return
    this.capturing.dropped.add(id)
    this.capturing.calls = this.capturing.calls.filter((call) => call.id !== id)
    this.emitCapture()
  }

  reportCapture(): Draft {
    if (this.capturing?.phase !== 'pronto') throw new Error('Esta captura não existe mais. Comece de novo.')
    return this.withCalls({ ...this.capturing.draft, id: randomUUID(), evidence: { ...this.capturing.draft.evidence, apis: undefined } }, this.capturing.calls)
  }

  endCapture(): void {
    if (!this.capturing) return
    clearTimeout(this.capturing.timer)
    this.capturing = null
    this.emitCapture()
  }

  /** O que já foi capturado continua na tela. */
  private stopWaiting(): void {
    if (this.capturing?.phase !== 'pronto') this.endCapture()
  }

  async draftFromRequest(id: number): Promise<Draft> {
    const request = this.detail(id)
    if (!request) throw new Error('Esta requisição não está mais na lista.')
    const path = new URL(request.url).pathname
    const outcome = request.status === null ? 'não teve resposta' : `retornou ${request.status}`
    return {
      id: randomUUID(),
      title: `${request.method} ${path} ${outcome}`,
      evidence: { ...this.evidence(), request: { ...request } },
      images: [image('pagina.png', 'Página no momento do relato', await this.capture())],
    }
  }

  private evidence(): Evidence {
    const wc = this.view.webContents
    return {
      pageUrl: wc.getURL(),
      pageTitle: wc.getTitle(),
      viewport: this.viewport,
      userAgent: wc.getUserAgent(),
      capturedAt: new Date().toISOString(),
      element: null,
      request: null,
      consoleErrors: this.consoleErrors(),
      ...(this.condition && { network: this.condition }),
    }
  }

  private capture(): Promise<NativeImage> {
    return this.inTurn(async () => {
      const { data } = (await this.send('Page.captureScreenshot', { format: 'png' })) as { data: string }
      return nativeImage.createFromBuffer(Buffer.from(data, 'base64'))
    })
  }

  // ---- Rede e console ----

  detail(id: number): NetworkDetail | null {
    return this.network.find((entry) => entry.id === id) ?? null
  }

  clearLogs(): void {
    this.network = []
    this.tagLog.clear()
    this.logs = []
    this.active.clear()
    this.flush()
  }

  private onCdp(method: string, params: any): void {
    switch (method) {
      case 'Page.javascriptDialogOpening':
        // Um alerta pararia a automação à espera de um clique que ninguém dará.
        if (this.automations > 0) void this.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {})
        return
      case 'Page.frameNavigated':
        // Uma resposta que a página anterior não leu nunca é encerrada pelo Chromium, e seguraria cada passo seguinte.
        if (!params.frame.parentId) for (const entry of this.active.values()) entry.left = entry.loaderId !== params.frame.loaderId
        return
      case 'Page.javascriptDialogClosed':
        if (!params.result) this.recording?.onEvent({ type: 'aviso', reason: 'dialogo' })
        return
      case 'Runtime.bindingCalled':
        if (params.name === CLICK_BINDING) this.onTargetClick(JSON.parse(params.payload) as { from: number; at: number })
        if (params.name === BINDING) this.recording?.onEvent(JSON.parse(params.payload) as Recorded)
        return
      case 'Overlay.inspectNodeRequested':
        this.onNodePicked(params.backendNodeId).catch((error: Error) =>
          this.log('error', `Falha ao capturar o elemento: ${error.message}`, 'SentinelQA'),
        )
        return
      case 'Input.dragIntercepted':
        this.dragged = params.data
        return
      case 'Fetch.requestPaused':
        // A página pode ter saído antes da resposta simulada.
        this.onPaused(params).catch(() => {})
        return
      case 'Network.requestWillBeSent':
        return this.onRequest(params)
      case 'Network.responseReceived':
        return this.onResponse(params.requestId, params.response)
      case 'Network.loadingFinished':
        void this.onFinished(params.requestId, params.timestamp)
        return
      case 'Network.loadingFailed': {
        const entry = this.active.get(params.requestId)
        if (!entry) return
        if (!params.blockedReason && wasInterrupted(entry.status, params.canceled ? 'canceled' : params.errorText)) entry.interrupted = true
        else entry.error = params.blockedReason ? `Bloqueada: ${params.blockedReason}` : entry.simulated ? `${SIMULATED}: ${params.errorText}` : params.errorText
        this.finish(params.requestId, params.timestamp)
        return
      }
      case 'Runtime.exceptionThrown': {
        const { exceptionDetails: e } = params
        return this.log('error', e.exception?.description ?? e.text, `${e.url ?? ''}:${(e.lineNumber ?? 0) + 1}`)
      }
      case 'Runtime.consoleAPICalled': {
        const text = params.args
          .map((arg: any) => String(arg.value ?? arg.unserializableValue ?? arg.description ?? arg.type))
          .join(' ')
        const level = params.type === 'error' || params.type === 'assert' ? 'error' : params.type === 'warning' ? 'warning' : 'info'
        const frame = params.stackTrace?.callFrames[0]
        return this.log(level, text, frame ? `${frame.url}:${frame.lineNumber + 1}` : '')
      }
      case 'Log.entryAdded': {
        const { level, text, url } = params.entry
        return this.log(level === 'error' || level === 'warning' ? level : 'info', url ? `${text} (${url})` : text, url ?? '')
      }
    }
  }

  private onRequest(params: {
    requestId: string
    loaderId?: string
    request: CdpRequest
    type?: string
    timestamp: number
    wallTime: number
    redirectResponse?: CdpResponse
  }): void {
    if (params.redirectResponse) {
      // O redirecionamento reaproveita o mesmo requestId: encerra a etapa anterior antes de abrir outra.
      this.onResponse(params.requestId, params.redirectResponse)
      this.finish(params.requestId, params.timestamp)
    }
    const { request } = params
    if (!/^https?:/i.test(request.url)) return
    const entry = {
      id: this.nextId++,
      method: request.method,
      url: request.url + (request.urlFragment ?? ''),
      type: params.type ?? 'Other',
      status: null,
      statusText: '',
      error: null,
      startedAt: new Date(params.wallTime * 1000).toISOString(),
      durationMs: null,
      requestHeaders: request.headers,
      requestBody: request.postData?.slice(0, MAX_BODY) ?? null,
      responseHeaders: {},
      responseBody: null,
      ...(this.simulated.delete(params.requestId) ? { simulated: true } : {}),
      requestId: params.requestId,
      loaderId: params.loaderId ?? '',
      startedMono: params.timestamp,
      mime: '',
    }
    this.active.set(params.requestId, entry)
    this.network.push(entry)
    this.pageOf.set(entry, this.url)
    if (!this.tagLog.add(entry) && request.hasPostData && !request.postData) void this.lateBody(entry)
    if (this.network.length > MAX_ENTRIES) dropOldest(this.network)
    this.scheduleFlush()
  }

  /** Um corpo enviado como arquivo não vem com o aviso da chamada: é pedido à parte. */
  private async lateBody(entry: NetworkDetail & { requestId: string }): Promise<void> {
    const answer = (await this.send('Network.getRequestPostData', { requestId: entry.requestId }).catch(() => null)) as { postData?: string } | null
    if (!answer?.postData) return
    entry.requestBody = answer.postData.slice(0, MAX_BODY)
    if (this.tagLog.add(entry)) this.scheduleFlush()
  }

  private onResponse(requestId: string, response: CdpResponse): void {
    const entry = this.active.get(requestId)
    if (!entry) return
    entry.status = response.status
    entry.statusText = entry.simulated ? SIMULATED : response.statusText
    entry.responseHeaders = response.headers
    entry.mime = response.mimeType
    this.scheduleFlush()
  }

  private async onFinished(requestId: string, timestamp: number): Promise<void> {
    const entry = this.active.get(requestId)
    if (!entry) return
    this.finish(requestId, timestamp)
    // O corpo some quando a página navega, então é lido já. Só interessa em APIs, em páginas e em falhas.
    const relevant = isData(entry.type) || /^document$/i.test(entry.type) || (entry.status ?? 0) >= 400
    if (!relevant || /^(image|font|audio|video)\//.test(entry.mime)) return
    try {
      const { body, base64Encoded } = (await this.send('Network.getResponseBody', { requestId })) as {
        body: string
        base64Encoded: boolean
      }
      entry.responseBody = base64Encoded ? '(conteúdo binário)' : body.slice(0, MAX_BODY)
    } catch {
      // Respostas sem corpo (204, HEAD) não têm o que ler.
    }
  }

  private finish(requestId: string, timestamp: number): void {
    const entry = this.active.get(requestId)
    if (!entry) return
    entry.durationMs = Math.round((timestamp - entry.startedMono) * 1000)
    this.active.delete(requestId)
    this.scheduleFlush()
  }

  private log(level: ConsoleEntry['level'], text: string, source: string): void {
    const entry = { id: this.nextId++, level, text: text.slice(0, 4000), source, at: new Date().toISOString() }
    this.logs.push(entry)
    this.pageOf.set(entry, this.url)
    if (this.logs.length > MAX_ENTRIES) this.logs.shift()
    this.scheduleFlush()
  }

  /** Agrupa rajadas de eventos para não redesenhar a interface a cada requisição. */
  private scheduleFlush(): void {
    this.flushTimer ??= setTimeout(() => this.flush(), 100)
  }

  private flush(): void {
    if (this.flushTimer) clearTimeout(this.flushTimer)
    this.flushTimer = null
    if (this.capturing && this.capturing.phase !== 'espera') this.collectCalls()
    this.emit(
      'network',
      this.network.map(toEntry),
    )
    this.emit('console', this.logs)
    this.emit('tags', this.tagLog.list())
  }

  emitPage(): void {
    const wc = this.view.webContents
    if (!wc || wc.isDestroyed()) return
    const url = wc.getURL()
    const state: PageState = {
      url: url === 'about:blank' ? '' : url,
      title: wc.getTitle(),
      loading: wc.isLoading(),
      canGoBack: wc.navigationHistory.canGoBack(),
      canGoForward: wc.navigationHistory.canGoForward(),
      error: this.loadError,
      viewport: this.viewport,
      scale: this.scale,
      inspecting: this.inspecting,
      collecting: this.collecting,
    }
    this.emit('page', state)
  }

  private send(method: string, params?: object): Promise<unknown> {
    return this.view.webContents.debugger.sendCommand(method, params)
  }
}

/** O que a lista mostra, sem cabeçalhos nem corpos. */
const toEntry = ({ id, method, url, type, status, statusText, error, startedAt, durationMs, simulated, interrupted }: NetworkDetail): NetworkEntry => ({
  id, method, url, type, status, statusText, error, startedAt, durationMs, ...(simulated ? { simulated } : {}), ...(interrupted ? { interrupted } : {}),
})

/** Sem os campos internos da escuta da rede. */
const plainDetail = (entry: NetworkDetail): NetworkDetail => {
  const { requestHeaders, requestBody, responseHeaders, responseBody } = entry
  return { ...toEntry(entry), requestHeaders, requestBody, responseHeaders, responseBody }
}
