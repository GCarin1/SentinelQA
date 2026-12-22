import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { nativeImage, session, WebContentsView, type BaseWindow, type NativeImage } from 'electron'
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
import type { Picked, Recorded } from '../../shared/recording'
import { BINDING, PICK, RECORDER } from '../recorder-script'
import { toLogin, type Login } from './login'
import { DESCRIBE_ELEMENT } from './inspect-element'
import { CLICK_BINDING, CLICK_WORLD, ELEMENT_FRAME, TARGET_ELEMENT, WAIT_CLICK } from './target-element'
import { outline } from './image'
import { wasInterrupted, hasFailed, headersOf, hostsOf, isData, MAX_BODY, MAX_ENTRIES, MAX_RESPONSE, normalizeUrl, STILL, type ApiRequest, type BrowserPort } from './port'

/** Contexto de execução da gravação: o site não enxerga o que roda nele. */
const RECORDER_WORLD = 'sentinel-gravacao'
const KEY_CODES: Record<string, number> = { Enter: 13, Tab: 9, Escape: 27, ArrowDown: 40, ArrowUp: 38 }

const HIGHLIGHT = {
  showInfo: true,
  contentColor: { r: 110, g: 143, b: 179, a: 0.4 },
  paddingColor: { r: 125, g: 158, b: 128, a: 0.4 },
  borderColor: { r: 201, g: 168, b: 106, a: 0.5 },
  marginColor: { r: 190, g: 130, b: 100, a: 0.4 },
}

/** O verificador tem 1,5 MB, então só é lido quando a pessoa pede. */
const fromHere = createRequire(__filename)
let loadedAxe: { source: string; locale: string } | null = null
const axe = () => (loadedAxe ??= { source: readFileSync(fromHere.resolve('axe-core/axe.min.js'), 'utf8'), locale: readFileSync(fromHere.resolve('axe-core/locales/pt_BR.json'), 'utf8') })

type Emit = <K extends 'apiCapture' | 'page' | 'network' | 'console' | 'draft' | 'simulations'>(event: K, payload: Events[K]) => void

/* Recortes do protocolo DevTools usados aqui. */
interface CdpRequest {
  url: string
  urlFragment?: string
  method: string
  headers: Record<string, string>
  postData?: string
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
  /** Intervalo em que as chamadas contam, em ms. Vazio até o clique. */
  from: number
  until: number
  calls: NetworkDetail[]
  dropped: Set<number>
  timer?: NodeJS.Timeout
}

export class SiteBrowser implements BrowserPort {
  view: WebContentsView
  private cleanCount = 0
  private area: Rect | null = null
  private custom: Viewport | null
  private inspecting = false
  private loadError: string | null = null
  private network: NetworkDetail[] = []
  private active = new Map<string, NetworkDetail & { requestId: string; startedMono: number; mime: string }>()
  private logs: ConsoleEntry[] = []
  private nextId = 1
  private flushTimer: NodeJS.Timeout | null = null
  private metricsKey = ''
  /** Na captura para comparar telas, a página fica no tamanho real. */
  private still = false
  private rules: Simulation[] = []
  /** Chamadas à espera de uma demora simulada, pelo número da rede. */
  private delayed = new Set<string>()
  /** Resposta simulada que a rede ainda não anunciou. */
  private simulated = new Set<string>()
  private automations = 0
  /** Sem site aberto, a interface mostra a tela inicial no lugar da camada nativa. */
  private blank = true
  private recording: { scriptId: string; onEvent: (event: Recorded) => void } | null = null
  /** Espera um clique para verificar, em vez de relatar um bug. */
  private capturing: Capture | null = null
  /** Abre o menu de ações do elemento. */
  onElementMenu: (target: TargetElement) => void = () => {}
  private onPick: ((picked: Picked) => void) | null = null

  constructor(
    private window: BaseWindow,
    private emit: Emit,
    viewport: Viewport | null,
  ) {
    this.custom = viewport
    this.view = this.createView('persist:site')
  }

  private createView(name: string): WebContentsView {
    const partition = session.fromPartition(name)
    partition.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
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
    wc.setWindowOpenHandler(({ url }) => {
      // Sem abas por enquanto: um link de nova janela abre na mesma página.
      if (/^https?:/i.test(url) && current()) void this.navigate(url).catch(() => {})
      return { action: 'deny' }
    })
    wc.on('will-navigate', (event) => {
      if (!/^(https?:|about:blank)/i.test(event.url)) event.preventDefault()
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
    cdp.on('message', (_event, method, params) => this.view === view && this.onCdp(method, params))
    await this.view.webContents.loadURL('about:blank')
    for (const domain of ['Page', 'DOM', 'Runtime', 'Log', 'Overlay']) await cdp.sendCommand(`${domain}.enable`)
    await cdp.sendCommand('Network.enable', { maxPostDataSize: MAX_BODY })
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

  setBounds(area: Rect | null): void {
    this.area = area
    this.layout()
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
    const shown = !this.blank && this.area !== null && this.area.width > 0 && this.area.height > 0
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

  /** Mantém a página ativa durante o trabalho, mesmo que a tela mostre outra coisa. */
  async automate<T>(viewport: Viewport | null, work: () => Promise<T>): Promise<T> {
    const previous = this.custom
    const { rules } = this
    this.stopWaiting()
    // O que a pessoa simulou na aba Navegador não muda o resultado de um teste.
    await this.simulate([])
    this.automations++
    this.custom = viewport
    this.layout()
    try {
      return await work()
    } finally {
      this.automations--
      this.custom = previous
      this.layout()
      await this.simulate(rules).catch(() => {})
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
    return [...this.active.values()].some((entry) => isData(entry.type) && !this.delayed.has(entry.requestId))
  }

  get hosts(): Set<string> {
    return hostsOf(this.url, this.network)
  }

  async open(url: string): Promise<void> {
    await this.navigate(url)
    if (this.loadError) throw new Error(this.loadError)
  }

  /** O protocolo recebe a posição na tela; a página pode estar reduzida para caber na janela. */
  async click(x: number, y: number): Promise<void> {
    const shown = this.area !== null && this.area.width > 0
    const scale = shown ? this.scale : 1
    const mouse = (type: string, extra = {}) =>
      this.send('Input.dispatchMouseEvent', { type, x: x * scale, y: y * scale, ...extra })
    await mouse('mouseMoved')
    await mouse('mousePressed', { button: 'left', clickCount: 1 })
    await mouse('mouseReleased', { button: 'left', clickCount: 1 })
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
    const { frameTree } = (await this.send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } }
    const { executionContextId: contextId } = (await this.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'sentinel-acessibilidade' })) as { executionContextId: number }
    const run = async (expression: string) => {
      const { result, exceptionDetails } = (await this.send('Runtime.evaluate', { expression, contextId, awaitPromise: true, returnByValue: true })) as { result: { value: unknown }; exceptionDetails?: { exception?: { description?: string }; text: string } }
      if (exceptionDetails) throw new Error(`A verificação não terminou: ${exceptionDetails.exception?.description?.split('\n')[0] ?? exceptionDetails.text}`)
      return result.value
    }
    const { source, locale } = axe()
    await run(`${source};void 0`)
    // Só o quadro principal: a verificação não entra em iframes.
    return toIssues((await run(`axe.configure({ locale: ${locale} }), axe.run(document, { iframes: false, resultTypes: ['violations'] }).then(({ violations }) => JSON.parse(JSON.stringify(violations)))`)) as RawIssue[])
  }

  async highlight(selector: string): Promise<void> {
    const found = await this.evaluate<boolean>(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); el?.scrollIntoView({ block: 'center' }); return !!el })()`,
    )
    if (!found) throw new Error('Este elemento não está mais na página. Verifique de novo.')
    const { root } = (await this.send('DOM.getDocument', { depth: 0 })) as { root: { nodeId: number } }
    const { nodeId } = (await this.send('DOM.querySelector', { nodeId: root.nodeId, selector })) as { nodeId: number }
    await this.send('Overlay.highlightNode', { nodeId, highlightConfig: HIGHLIGHT })
    setTimeout(() => void this.send('Overlay.hideHighlight').catch(() => {}), 2500)
  }

  async reportAccessibility(issue: AccessibilityIssue, index: number): Promise<Draft> {
    const node = issue.nodes[index]
    if (!node) throw new Error('Este elemento não está mais na lista. Verifique de novo.')
    const { result } = (await this.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(node.selector)})` })) as { result: { objectId?: string } }
    if (!result.objectId) throw new Error('Este elemento não está mais na página. Verifique de novo.')
    return { ...(await this.draftFromElement(result.objectId)), title: issue.title, description: issueText(issue, node) }
  }

  async stillShot(ignore: string[]): Promise<Buffer> {
    const { viewport } = this
    // Uma folha adotada não passa pela política de conteúdo do site, que pode recusar um estilo escrito na página.
    const covered = ignore.map((selector) => `${selector} { background: #808080 !important; } ${selector}, ${selector} * { color: transparent !important; } ${selector} * { visibility: hidden !important; }`)
    await this.evaluate(`(() => { const sheet = new CSSStyleSheet(); sheet.replaceSync(${JSON.stringify([STILL, ...covered].join('\n'))}); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; window.__sentinelTela = sheet; return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))) })()`)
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
      await this.evaluate('(() => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== window.__sentinelTela); delete window.__sentinelTela })()').catch(() => {})
    }
  }

  async screenshot(): Promise<Buffer> {
    return (await this.capture()).toJPEG(80)
  }

  async preview(): Promise<string> {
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
  async fetch(request: ApiRequest, signal: AbortSignal): Promise<{ status: number; body: string }> {
    const { url, method, body } = request
    const response = await this.view.webContents.session.fetch(normalizeUrl(new URL(url, this.url || undefined).href), {
      method,
      credentials: 'include',
      signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
      headers: headersOf(request),
      ...(body ? { body } : {}),
    })
    return { status: response.status, body: (await response.text()).slice(0, MAX_RESPONSE) }
  }

  failures(): NetworkDetail[] {
    return this.network.filter(hasFailed)
  }

  consoleErrors(): string[] {
    return this.logs
      .filter((log) => log.level === 'error')
      .slice(-10)
      .map((log) => log.text)
  }

  async draft(title: string, requestId?: number): Promise<Draft> {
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
    await this.setInspecting(true)
    this.onPick = onPick
  }

  // ---- Inspeção e evidências ----

  async setInspecting(on: boolean): Promise<void> {
    if (on) this.stopWaiting()
    this.inspecting = on
    this.onPick = null
    await this.send('Overlay.setInspectMode', {
      mode: on ? 'searchForNode' : 'none',
      highlightConfig: HIGHLIGHT,
    })
    this.emitPage()
  }

  private async onNodePicked(backendNodeId: number): Promise<void> {
    const { onPick } = this
    await this.setInspecting(false)
    await this.send('Overlay.hideHighlight')
    const { object } = (await this.send('DOM.resolveNode', { backendNodeId })) as { object: { objectId: string } }
    if (onPick) {
      const { result } = (await this.send('Runtime.callFunctionOn', {
        objectId: object.objectId,
        functionDeclaration: PICK,
        returnByValue: true,
      })) as { result: { value: Picked | Extract<Recorded, { type: 'aviso' }>['reason'] } }
      if (typeof result.value === 'string') this.recording?.onEvent({ type: 'aviso', reason: result.value })
      else onPick(result.value)
      return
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
    const element = result.value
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

  private async callOn<T>(objectId: string, functionDeclaration: string): Promise<T> {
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
    const known = this.capturing?.phase === 'pronto' && this.capturing.selector === info.selector && this.capturing.draft.evidence.pageUrl === this.view.webContents.getURL() ? this.capturing.calls : []
    return this.withCalls(
      {
        id: randomUUID(),
        title: `Problema em ${name.slice(0, 50)}`,
        evidence: { ...this.evidence(), consoleErrors: [], element: { ...info, text: '', html: '', styles: {} } },
        images: [image('elemento.png', 'Elemento', await this.elementImage(target))],
      },
      known,
    )
  }

  private withCalls(draft: Draft, calls: NetworkDetail[]): Draft {
    if (!calls.length) return draft
    return { ...draft, evidence: { ...draft.evidence, apis: calls.map(plainDetail) } }
  }

  /** Espera a pessoa clicar no elemento e junta as chamadas de API que vierem. O aplicativo nunca clica. */
  async captureApis(target: TargetElement): Promise<void> {
    // Um teste agendado pode ter começado com o menu aberto.
    if (!this.canOpenMenu) throw new Error('Espere o teste ou a gravação terminar para capturar as APIs.')
    if (target.framed) throw new Error('A captura de APIs não alcança elementos dentro de um quadro da página.')
    this.endCapture()
    const draft = await this.reportElement(target)
    const { frameTree } = (await this.send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } }
    const { executionContextId } = (await this.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: CLICK_WORLD })) as { executionContextId: number }
    await this.send('Runtime.addBinding', { name: CLICK_BINDING, executionContextName: CLICK_WORLD })
    const { node } = (await this.send('DOM.describeNode', { objectId: target.objectId })) as { node: { backendNodeId: number } }
    const { object } = (await this.send('DOM.resolveNode', { backendNodeId: node.backendNodeId, executionContextId })) as { object: { objectId: string } }
    this.capturing = { name: target.name, selector: target.info.selector, draft, phase: 'espera', from: 0, until: 0, calls: [], dropped: new Set() }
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
    this.emit('apiCapture', capturing && { element: capturing.name, phase: capturing.phase, calls: capturing.calls.map(toEntry) })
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
    }
  }

  private async capture(): Promise<NativeImage> {
    const { data } = (await this.send('Page.captureScreenshot', { format: 'png' })) as { data: string }
    return nativeImage.createFromBuffer(Buffer.from(data, 'base64'))
  }

  // ---- Rede e console ----

  detail(id: number): NetworkDetail | null {
    return this.network.find((entry) => entry.id === id) ?? null
  }

  clearLogs(): void {
    this.network = []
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
      startedMono: params.timestamp,
      mime: '',
    }
    this.active.set(params.requestId, entry)
    this.network.push(entry)
    if (this.network.length > MAX_ENTRIES) this.network.shift()
    this.scheduleFlush()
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
    // O corpo some quando a página navega, então é lido já. Só interessa em APIs e em falhas.
    const relevant = isData(entry.type) || (entry.status ?? 0) >= 400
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
    this.logs.push({ id: this.nextId++, level, text: text.slice(0, 4000), source, at: new Date().toISOString() })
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

function image(name: string, label: string, content: NativeImage) {
  return { name, label, dataUrl: content.toDataURL() }
}

function cropTo(shot: NativeImage, box: Rect, viewportWidth: number): NativeImage | null {
  const size = shot.getSize()
  const ratio = size.width / viewportWidth
  const x = Math.max(0, Math.floor(box.x * ratio))
  const y = Math.max(0, Math.floor(box.y * ratio))
  const width = Math.min(size.width, Math.ceil((box.x + box.width) * ratio)) - x
  const height = Math.min(size.height, Math.ceil((box.y + box.height) * ratio)) - y
  return width > 0 && height > 0 ? shot.crop({ x, y, width, height }) : null
}
