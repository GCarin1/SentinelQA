import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { chromium, firefox, webkit, type Browser, type BrowserContext, type Page, type Request, type Route, type Video } from 'playwright-core'
import { BROWSER_LABEL, type BrowserId, type BrowserInfo } from '../../shared/browsers'
import { ruleFor, SIMULATED, simulatedHeaders, type Simulation } from '../../shared/simulate'
import type { Draft, ElementInfo, NetworkDetail, Rect, Viewport } from '../../shared/types'
import { nativeImage } from 'electron'
import { FIND_DEFECT, type DefectPlace } from '../driver-scripts'
import { elementImages, image } from './image'
import type { Login } from './login'
import { wasInterrupted, hasFailed, headersOf, hostsOf, isData, MAX_BODY, MAX_ENTRIES, MAX_RESPONSE, normalizeUrl, STILL, type ApiRequest, type BrowserPort } from './port'

export type ExternalId = Exclude<BrowserId, 'embutido'>

/** Onde os instaladores do Chrome e do Edge colocam o executável. */
function installedPath(id: 'chrome' | 'edge'): string | null {
  const override = process.env['SENTINELQA_CHROME']
  if (id === 'chrome' && override) return override
  const tail = id === 'chrome' ? ['Google', 'Chrome', 'Application', 'chrome.exe'] : ['Microsoft', 'Edge', 'Application', 'msedge.exe']
  const roots = ['PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'].flatMap((name) => process.env[name] ?? [])
  return roots.map((root) => join(root, ...tail)).find((path) => existsSync(path)) ?? null
}

function executableOf(id: ExternalId): string | null {
  if (id === 'chrome' || id === 'edge') return installedPath(id)
  const path = (id === 'firefox' ? firefox : webkit).executablePath()
  return path && existsSync(path) ? path : null
}

export function listBrowsers(): BrowserInfo[] {
  const external = (['chrome', 'edge', 'firefox', 'webkit'] as const).map((id) => ({
    id,
    label: BROWSER_LABEL[id],
    available: executableOf(id) !== null,
    downloadable: id === 'firefox' || id === 'webkit',
  }))
  return [{ id: 'embutido', label: BROWSER_LABEL.embutido, available: true, downloadable: false }, ...external]
}

/** O programa que o Playwright usa para gravar vídeo já está no computador. */
export function hasVideoRecorder(): boolean {
  // O Playwright não publica este caminho na API. Se ele mudar, a gravação só fica indisponível.
  try {
    const { registry } = createRequire(__filename)('playwright-core/lib/coreBundle')
    return existsSync(registry.registry.findExecutable('ffmpeg').executablePath())
  } catch {
    return false
  }
}

/** Baixa um navegador, ou o gravador de vídeo, na versão que o Playwright deste aplicativo espera. */
export function downloadBrowser(id: 'firefox' | 'webkit' | 'ffmpeg'): Promise<void> {
  const folder = dirname(createRequire(__filename).resolve('playwright-core/package.json'))
  // No aplicativo instalado, o instalador do Playwright fica fora do pacote para rodar como programa.
  const cli = join(folder.replace(/app\.asar(?!\.)/, 'app.asar.unpacked'), 'cli.js')
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, 'install', id], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    let stderr = ''
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr = (stderr + chunk).slice(-400)))
    child.on('error', reject)
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`O download do ${id === 'ffmpeg' ? 'gravador de vídeo' : BROWSER_LABEL[id]} falhou. ${stderr.trim()}`)),
    )
  })
}

export interface LaunchOptions {
  id: ExternalId
  viewport: Viewport
  visible: boolean
  /** Monitor e posição da janela, quando o navegador permite escolher. */
  position: Pick<Rect, 'x' | 'y'> | null
  /** Sessão do embutido, ou null para abrir sem login. */
  login: Login | null
  /** Pasta onde gravar o vídeo, ou null para não gravar. */
  videoDir: string | null
}

/** Navegador instalado na máquina, com janela e sessão próprias a cada execução. */
export class ExternalBrowser implements BrowserPort {
  private network: NetworkDetail[] = []
  private entries = new Map<Request, NetworkDetail>()
  private pending = new Set<Request>()
  private errors: string[] = []
  private nextId = 1
  private rules: Simulation[] = []
  /** Chamadas à espera de uma demora simulada. A página pode mostrar o carregamento, e o teste segue. */
  private delayed = new Set<Request>()
  private userAgent = ''
  private page!: Page
  /** Chamado quando a última janela fecha, pelo usuário ou por falha do navegador. */
  onClosed: (() => void) | null = null

  private constructor(
    private browser: Browser,
    private context: BrowserContext,
    readonly viewport: Viewport,
    private newContext: () => Promise<BrowserContext>,
  ) {}

  static async launch({ id, viewport, visible, position, login, videoDir }: LaunchOptions): Promise<ExternalBrowser> {
    const executablePath = executableOf(id)
    if (!executablePath) throw new Error(`O ${BROWSER_LABEL[id]} não está disponível neste computador.`)
    const chromiumBased = id === 'chrome' || id === 'edge'
    const type = chromiumBased ? chromium : id === 'firefox' ? firefox : webkit
    const browser = await type.launch({
      executablePath,
      headless: !visible,
      // Sites desconhecidos rodam isolados, como no uso normal do navegador.
      chromiumSandbox: process.platform === 'win32',
      args: chromiumBased && position ? [`--window-position=${Math.round(position.x)},${Math.round(position.y)}`] : [],
    })
    try {
      const newContext = async () => {
        const context = await browser.newContext({
          viewport,
          ...(videoDir ? { recordVideo: { dir: videoDir, size: videoSize(viewport) } } : {}),
          ...(login ? { storageState: { cookies: [], origins: login.origins } } : {}),
        })
        // Um a um: um cookie que este navegador recusa não pode derrubar os outros.
        await Promise.all((login?.cookies ?? []).map((cookie) => context.addCookies([cookie]).catch(() => {})))
        return context
      }
      const self = new ExternalBrowser(browser, await newContext(), viewport, newContext)
      browser.on('disconnected', () => self.onClosed?.())
      await self.start()
      self.userAgent = await self.page.evaluate<string>('navigator.userAgent')
      return self
    } catch (error) {
      await browser.close()
      throw error
    }
  }

  private async start(): Promise<void> {
    const { context } = this
    // Um link que abre outra aba leva a automação para ela, como faria uma pessoa.
    context.on('page', (page) => this.context === context && this.attach(page))
    this.attach(await context.newPage())
  }

  async reset(): Promise<void> {
    const old = this.context
    // A sessão nova assume antes de a antiga fechar: a janela não fica sem página.
    this.context = await this.newContext()
    this.rules = []
    this.delayed.clear()
    await this.start()
    await old.close()
    this.entries.clear()
    this.pending.clear()
    this.network = []
    this.errors = []
  }

  async close(): Promise<void> {
    this.onClosed = null
    // Fechar antes a sessão termina de escrever o vídeo.
    await this.context.close().catch(() => {})
    await this.browser.close().catch(() => {})
  }

  /** Vídeo da página atual. O arquivo só fica completo depois de `close`. */
  get video(): Video | null {
    return this.page.video()
  }

  async simulate(rules: Simulation[]): Promise<void> {
    const { context } = this
    if (!rules.length && this.rules.length) await context.unrouteAll({ behavior: 'ignoreErrors' })
    // O filtro vê cada chamada na hora em que ela sai, então a lista pode mudar sem registrar de novo.
    if (rules.length && !this.rules.length) await context.route('**/*', (route) => void this.answer(route).catch(() => {}))
    this.rules = rules
  }

  private async answer(route: Route): Promise<void> {
    const request = route.request()
    const rule = isData(request.resourceType()) ? ruleFor(this.rules, request.method(), request.url()) : undefined
    if (!rule) return route.fallback()
    const entry = this.entries.get(request)
    if (entry) entry.simulated = true
    if (rule.effect === 'sem-conexao') return route.abort('internetdisconnected')
    if (rule.effect === 'lenta') {
      this.delayed.add(request)
      await new Promise((resolve) => setTimeout(resolve, (rule.seconds ?? 0) * 1000))
      this.delayed.delete(request)
      return route.fallback()
    }
    return route.fulfill({ status: rule.status!, headers: simulatedHeaders(rule.body, request.headers()['origin']), body: rule.body ?? '' })
  }

  private attach(page: Page): void {
    if (this.page === page) return
    this.page = page
    page.on('close', () => {
      const left = this.context.pages().at(-1)
      if (!left) this.onClosed?.()
      else if (this.page === page) this.page = left
    })
    page.on('dialog', (dialog) => void dialog.accept().catch(() => {}))
    page.on('console', (message) => message.type() === 'error' && this.logError(message.text()))
    page.on('pageerror', (error) => this.logError(error.message))
    page.on('request', (request) => this.onRequest(request))
    // O status fica conhecido antes do fim: uma resposta abandonada no meio não vira falha.
    page.on('response', (response) => {
      const entry = this.entries.get(response.request())
      if (entry) entry.status = response.status()
    })
    page.on('requestfinished', (request) => void this.onFinished(request))
    page.on('requestfailed', (request) => {
      const entry = this.entries.get(request)
      const reason = request.failure()?.errorText ?? 'Falhou'
      if (entry && wasInterrupted(entry.status, reason)) entry.interrupted = true
      else if (entry) entry.error = `${entry.simulated ? `${SIMULATED}: ` : ''}${reason}`
      this.finish(request)
    })
  }

  private logError(text: string): void {
    this.errors.push(text.slice(0, 4000))
    if (this.errors.length > 50) this.errors.shift()
  }

  private onRequest(request: Request): void {
    if (!/^https?:/i.test(request.url())) return
    const entry: NetworkDetail = {
      id: this.nextId++,
      method: request.method(),
      url: request.url(),
      type: request.resourceType(),
      status: null,
      statusText: '',
      error: null,
      startedAt: new Date().toISOString(),
      durationMs: null,
      requestHeaders: request.headers(),
      requestBody: request.postData()?.slice(0, MAX_BODY) ?? null,
      responseHeaders: {},
      responseBody: null,
    }
    this.entries.set(request, entry)
    this.pending.add(request)
    this.network.push(entry)
    if (this.network.length > MAX_ENTRIES) this.network.shift()
  }

  private async onFinished(request: Request): Promise<void> {
    const entry = this.entries.get(request)
    if (!entry) return
    try {
      const response = await request.response()
      if (response) {
        entry.status = response.status()
        entry.statusText = entry.simulated ? SIMULATED : response.statusText()
        entry.responseHeaders = response.headers()
        const type = entry.responseHeaders['content-type'] ?? ''
        if ((isData(entry.type) || hasFailed(entry)) && !/^(image|font|audio|video)\//.test(type)) {
          entry.responseBody = (await response.text()).slice(0, MAX_BODY)
        }
      }
    } catch {
      // A página navegou antes da leitura: ficam os dados já obtidos.
    } finally {
      this.finish(request)
    }
  }

  private finish(request: Request): void {
    const entry = this.entries.get(request)
    if (entry) entry.durationMs = Math.max(0, Math.round(request.timing().responseEnd))
    this.entries.delete(request)
    this.pending.delete(request)
  }

  get url(): string {
    const url = this.page.url()
    return url === 'about:blank' ? '' : url
  }

  get busy(): boolean {
    return [...this.pending].some(
      (request) =>
        (isData(request.resourceType()) && !this.delayed.has(request)) || (request.isNavigationRequest() && request.frame() === this.page.mainFrame()),
    )
  }

  get hosts(): Set<string> {
    return hostsOf(this.url, this.network)
  }

  async open(url: string): Promise<void> {
    try {
      await this.page.goto(normalizeUrl(url), { waitUntil: 'load', timeout: 30_000 })
    } catch (error) {
      throw new Error(`A página não abriu (${(error as Error).message.split('\n')[0]}).`)
    }
  }

  evaluate<T>(expression: string): Promise<T> {
    return this.page.evaluate<T>(expression)
  }

  click(x: number, y: number): Promise<void> {
    return this.page.mouse.click(x, y)
  }

  insertText(text: string): Promise<void> {
    return this.page.keyboard.insertText(text)
  }

  pressKey(key: string): Promise<void> {
    return this.page.keyboard.press(key)
  }

  async fetch(request: ApiRequest, signal: AbortSignal) {
    const { url, method, body } = request
    const response = await this.context.request.fetch(normalizeUrl(new URL(url, this.url || undefined).href), {
      method,
      signal,
      timeout: 30_000,
      headers: headersOf(request),
      ...(body ? { data: body } : {}),
    })
    return { status: response.status(), body: (await response.text()).slice(0, MAX_RESPONSE) }
  }

  detail(requestId: number): NetworkDetail | null {
    return this.network.find((entry) => entry.id === requestId) ?? null
  }

  failures(): NetworkDetail[] {
    return this.network.filter(hasFailed)
  }

  consoleErrors(): string[] {
    return this.errors.slice(-10)
  }

  async draft(title: string, requestId?: number, place?: DefectPlace): Promise<Draft> {
    const request = requestId === undefined ? null : this.detail(requestId)
    const element = place ? await this.evaluate<ElementInfo | null>(FIND_DEFECT(place)) : null
    const shot = nativeImage.createFromBuffer(await this.page.screenshot({ type: 'png' }))
    return {
      id: randomUUID(),
      title,
      evidence: {
        pageUrl: this.url,
        pageTitle: await this.page.title(),
        viewport: this.viewport,
        userAgent: this.userAgent,
        capturedAt: new Date().toISOString(),
        element,
        request: request && { ...request },
        consoleErrors: this.consoleErrors(),
      },
      images: element ? elementImages(shot, element.box, this.viewport.width) : [image('pagina.png', 'Página no momento do relato', shot)],
    }
  }

  stillShot(ignore: string[]): Promise<Buffer> {
    const mask = ignore.map((selector) => this.page.locator(selector))
    return this.page.screenshot({ type: 'png', scale: 'css', animations: 'disabled', caret: 'hide', style: STILL, mask, maskColor: '#808080', timeout: 10_000 })
  }

  screenshot(): Promise<Buffer> {
    return this.page.screenshot({ type: 'jpeg', quality: 80, scale: 'css', timeout: 5_000 })
  }

  async preview(): Promise<string> {
    const shot = await this.page.screenshot({ type: 'jpeg', quality: 45, scale: 'css' })
    return `data:image/jpeg;base64,${shot.toString('base64')}`
  }
}

/** Até 1280 px de largura: o texto continua legível e o arquivo, pequeno. O codec só aceita lados pares. */
function videoSize({ width, height }: Viewport): Viewport {
  const scale = Math.min(1, 1280 / Math.max(width, height))
  const even = (side: number) => Math.max(2, Math.floor((side * scale) / 2) * 2)
  return { width: even(width), height: even(height) }
}
