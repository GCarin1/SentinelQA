import { randomUUID } from 'node:crypto'
import { nativeImage, session, WebContentsView, type BaseWindow, type NativeImage } from 'electron'
import type {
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
} from '../shared/types'
import { DESCRIBE_ELEMENT } from './inspect-element'
import { outline } from './image'

const MAX_ENTRIES = 500
const MAX_BODY = 64 * 1024

type Emit = <K extends 'page' | 'network' | 'console' | 'draft'>(event: K, payload: Events[K]) => void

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

export function normalizeUrl(input: string): string {
  const text = input.trim()
  if (!text) throw new Error('Informe um endereço.')
  const hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(text)
  const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/i.test(text)
  const url = new URL(hasScheme ? text : `${local ? 'http' : 'https'}://${text}`)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Só é possível abrir endereços http e https.')
  }
  return url.href
}

export class SiteBrowser {
  readonly view: WebContentsView
  private area: Rect | null = null
  private custom: Viewport | null
  private inspecting = false
  private loadError: string | null = null
  private network: NetworkDetail[] = []
  private active = new Map<string, NetworkDetail & { startedMono: number; mime: string }>()
  private logs: ConsoleEntry[] = []
  private nextId = 1
  private flushTimer: NodeJS.Timeout | null = null
  private metricsKey = ''

  constructor(
    window: BaseWindow,
    private emit: Emit,
    viewport: Viewport | null,
  ) {
    this.custom = viewport
    const partition = session.fromPartition('persist:site')
    partition.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
    this.view = new WebContentsView({
      webPreferences: { session: partition, sandbox: true, contextIsolation: true, nodeIntegration: false },
    })
    this.view.setVisible(false)
    window.contentView.addChildView(this.view)

    const wc = this.view.webContents
    wc.setWindowOpenHandler(({ url }) => {
      // Sem abas por enquanto: um link de nova janela abre na mesma página.
      if (/^https?:/i.test(url)) void this.navigate(url).catch(() => {})
      return { action: 'deny' }
    })
    wc.on('will-navigate', (event) => {
      if (!/^(https?:|about:blank)/i.test(event.url)) event.preventDefault()
    })
    for (const event of ['did-start-loading', 'did-stop-loading', 'did-navigate-in-page', 'page-title-updated'] as const) {
      wc.on(event as 'did-stop-loading', () => this.emitPage())
    }
    wc.on('did-navigate', () => {
      this.loadError = null
      this.emitPage()
    })
    wc.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
      // -3 é navegação cancelada por outra navegação, não uma falha.
      if (!isMainFrame || code === -3) return
      this.loadError = `A página não abriu (${description || code}).`
      this.emitPage()
    })
  }

  async start(): Promise<void> {
    const { debugger: cdp } = this.view.webContents
    cdp.attach('1.3')
    cdp.on('message', (_event, method, params) => this.onCdp(method, params))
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

  private get viewport(): Viewport {
    return this.custom ?? { width: Math.round(this.area?.width ?? 1280), height: Math.round(this.area?.height ?? 720) }
  }

  /** Viewport maior que a área disponível é reduzido na tela, sem mudar o tamanho que a página enxerga. */
  private get scale(): number {
    if (!this.area || !this.custom) return 1
    return Math.min(1, this.area.width / this.custom.width, this.area.height / this.custom.height)
  }

  private layout(): void {
    this.view.setVisible(this.area !== null && this.area.width > 0 && this.area.height > 0)
    if (!this.area) return
    const { viewport, scale, area } = this
    const width = Math.round(viewport.width * scale)
    const height = Math.round(viewport.height * scale)
    this.view.setBounds({ x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y), width, height })
    const key = this.custom ? `${viewport.width}x${viewport.height}@${scale}` : 'livre'
    if (key !== this.metricsKey) {
      this.metricsKey = key
      const command = this.custom
        ? this.send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 0, mobile: false, scale })
        : this.send('Emulation.clearDeviceMetricsOverride')
      command.catch(() => (this.metricsKey = ''))
    }
    this.emitPage()
  }

  // ---- Inspeção e evidências ----

  async setInspecting(on: boolean): Promise<void> {
    this.inspecting = on
    await this.send('Overlay.setInspectMode', {
      mode: on ? 'searchForNode' : 'none',
      highlightConfig: {
        showInfo: true,
        contentColor: { r: 110, g: 143, b: 179, a: 0.4 },
        paddingColor: { r: 125, g: 158, b: 128, a: 0.4 },
        borderColor: { r: 201, g: 168, b: 106, a: 0.5 },
        marginColor: { r: 190, g: 130, b: 100, a: 0.4 },
      },
    })
    this.emitPage()
  }

  private async onNodePicked(backendNodeId: number): Promise<void> {
    await this.setInspecting(false)
    await this.send('Overlay.hideHighlight')
    const { object } = (await this.send('DOM.resolveNode', { backendNodeId })) as { object: { objectId: string } }
    const { result } = (await this.send('Runtime.callFunctionOn', {
      objectId: object.objectId,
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
    this.emit('draft', {
      id: randomUUID(),
      title: `Problema em ${element.text.split('\n')[0]?.slice(0, 50) || element.selector}`,
      evidence: { ...this.evidence(), element },
      images,
    })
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
      consoleErrors: this.logs
        .filter((log) => log.level === 'error')
        .slice(-10)
        .map((log) => log.text),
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
      case 'Overlay.inspectNodeRequested':
        this.onNodePicked(params.backendNodeId).catch((error: Error) =>
          this.log('error', `Falha ao capturar o elemento: ${error.message}`, 'SentinelQA'),
        )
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
        entry.error = params.blockedReason ? `Bloqueada: ${params.blockedReason}` : params.errorText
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
    entry.statusText = response.statusText
    entry.responseHeaders = response.headers
    entry.mime = response.mimeType
    this.scheduleFlush()
  }

  private async onFinished(requestId: string, timestamp: number): Promise<void> {
    const entry = this.active.get(requestId)
    if (!entry) return
    this.finish(requestId, timestamp)
    // O corpo some quando a página navega, então é lido já. Só interessa em APIs e em falhas.
    const relevant = entry.type === 'XHR' || entry.type === 'Fetch' || (entry.status ?? 0) >= 400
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
    this.emit(
      'network',
      this.network.map(
        ({ id, method, url, type, status, statusText, error, startedAt, durationMs }): NetworkEntry => ({
          id, method, url, type, status, statusText, error, startedAt, durationMs,
        }),
      ),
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
