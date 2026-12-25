import { TagLog, type TagEvent } from '../../shared/analytics'
import { analyze } from '../security'
import type { SecurityReport } from '../../shared/security'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { chromium, firefox, webkit, type Browser, type BrowserContext, type ElementHandle, type Frame, type Page, type Request, type Route, type Video } from 'playwright-core'
import type { OpenWork } from './open'
import { BROWSER_LABEL, OPEN_BASE, type BrowserId, type BrowserInfo, type OpenBrowserId } from '../../shared/browsers'
import { NETWORK_SPEED, OFFLINE_NOTE } from '../../shared/condition'
import type { NetworkCondition } from '../../shared/preferences'
import { ruleFor, SIMULATED, simulatedHeaders, type Simulation } from '../../shared/simulate'
import type { Draft, ElementInfo, NetworkDetail, Rect, Viewport } from '../../shared/types'
import { nativeImage } from 'electron'
import { PAGE_TIMEOUT } from '../driver'
import { FIND_DEFECT, type DefectPlace } from '../driver-scripts'
import { elementImages, image } from './image'
import type { Login } from './login'
import { DRAG_STEPS, wasInterrupted, hasFailed, isUnseen, headersOf, hostsOf, isData, MAX_BODY, MAX_ENTRIES, dropOldest, inCondition, MAX_RESPONSE, normalizeUrl, requestUrl, STILL, type ApiRequest, type BrowserPort } from './port'

export type ExternalId = Exclude<BrowserId, 'embutido' | OpenBrowserId>

/** Onde os instaladores do Chrome e do Edge colocam o executável. */
function installedPath(id: 'chrome' | 'edge'): string | null {
  const override = process.env['SENTINELQA_CHROME']
  if (id === 'chrome' && override) return override
  if (process.platform === 'darwin') {
    const name = id === 'chrome' ? 'Google Chrome' : 'Microsoft Edge'
    return ['/Applications', join(homedir(), 'Applications')].map((root) => join(root, `${name}.app`, 'Contents', 'MacOS', name)).find((path) => existsSync(path)) ?? null
  }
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
  const open = (['edge-aberto', 'chrome-aberto'] as const).map((id) => ({ id, label: BROWSER_LABEL[id], available: executableOf(OPEN_BASE[id].id) !== null, downloadable: false }))
  return [{ id: 'embutido', label: BROWSER_LABEL.embutido, available: true, downloadable: false }, ...external, ...open]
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
  /** Pasta do perfil do SentinelQA, que guarda o login entre execuções, ou null para uma sessão que some no fim. */
  profileDir: string | null
  /** Rede simulada. Vale para a janela inteira e some com ela. */
  condition?: NetworkCondition
}

/** Extensões que a empresa instala podem fazer parte do login, e no Mac as Chaves do sistema protegem os cookies dele. O Playwright desligaria as duas. */
const PROFILE_KEEPS = ['--disable-extensions', '--disable-component-extensions-with-background-pages', '--disable-default-apps', '--use-mock-keychain']

/** Muitos logins de empresa não têm validade e sumiriam ao fechar o navegador. Restaurar a sessão os traz de volta, junto com as abas. */
const KEEP_SESSION = '--restore-last-session'

/** Abre o perfil sem automação nenhuma, para a pessoa entrar nos sistemas. Avisa quando a janela fecha. */
export function openProfile(id: 'chrome' | 'edge', dir: string, url: string, onClosed: () => void): Promise<void> {
  const file = executableOf(id)
  if (!file) return Promise.reject(new Error(`O ${BROWSER_LABEL[id]} não está disponível neste computador.`))
  mkdirSync(dir, { recursive: true })
  const args = [`--user-data-dir=${dir}`, KEEP_SESSION, '--no-first-run', '--no-default-browser-check', ...(process.platform !== 'linux' ? [] : ['--password-store=basic', '--no-sandbox']), ...(url ? [url] : [])]
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { stdio: 'ignore', detached: true })
    // A janela é da pessoa: fechar o SentinelQA não a fecha nem espera por ela.
    child.unref()
    child.once('spawn', resolve)
    child.once('error', (error) => {
      onClosed()
      reject(error)
    })
    child.once('exit', onClosed)
  })
}

type SessionState = Awaited<ReturnType<BrowserContext['storageState']>>

/** Navegador instalado na máquina, com janela e sessão próprias a cada execução. */
export class ExternalBrowser implements BrowserPort {
  private network: NetworkDetail[] = []
  private tagLog = new TagLog()
  private entries = new Map<Request, NetworkDetail>()
  /** Scripts da página, para ler o texto só quando alguém pede a análise. */
  private scripts = new WeakMap<NetworkDetail, Awaited<ReturnType<Page['goto']>> & object>()
  private pending = new Set<Request>()
  private errors: { text: string; page: string }[] = []
  private nextId = 1
  private rules: Simulation[] = []
  /** A página aberta já recebeu a condição de rede. */
  private limited: Promise<void> = Promise.resolve()
  /** Chamadas à espera de uma demora simulada. A página pode mostrar o carregamento, e o teste segue. */
  private delayed = new Set<Request>()
  private userAgent = ''
  private page!: Page
  /** Fica só na memória e some com o navegador. */
  private kept: SessionState | undefined
  /** Chamado quando a última janela fecha, pelo usuário ou por falha do navegador. */
  onClosed: (() => void) | null = null

  private constructor(
    /** Null com o perfil do SentinelQA, em que o navegador e a sessão são um só. */
    private browser: Browser | null,
    private context: BrowserContext,
    readonly viewport: Viewport,
    private newContext: (kept?: SessionState) => Promise<BrowserContext>,
    /** Abas deste trabalho, quando o navegador é o que a pessoa já tem aberto e atende outros ao mesmo tempo. */
    private own: Set<Page> | null = null,
    private work: OpenWork | null = null,
    private condition: NetworkCondition = '',
  ) {}

  /** Trabalha em uma aba nova do navegador que a pessoa já tem aberto, com a sessão dela. */
  static async inOpen(work: OpenWork, viewport: Viewport): Promise<ExternalBrowser> {
    const self = new ExternalBrowser(null, work.page.context(), viewport, () => Promise.reject(new Error('O navegador aberto tem uma sessão só.')), new Set(), work)
    self.reset = undefined
    try {
      await self.start()
      self.userAgent = await self.page.evaluate<string>('navigator.userAgent')
      return self
    } catch (error) {
      await self.close()
      throw error
    }
  }

  static async launch({ id, viewport, visible, position, login, videoDir, profileDir, condition = '' }: LaunchOptions): Promise<ExternalBrowser> {
    const executablePath = executableOf(id)
    if (!executablePath) throw new Error(`O ${BROWSER_LABEL[id]} não está disponível neste computador.`)
    const chromiumBased = id === 'chrome' || id === 'edge'
    const type = chromiumBased ? chromium : id === 'firefox' ? firefox : webkit
    const options = {
      executablePath,
      headless: !visible,
      // Sites desconhecidos rodam isolados, como no uso normal do navegador.
      chromiumSandbox: process.platform !== 'linux',
      args: chromiumBased && position ? [`--window-position=${Math.round(position.x)},${Math.round(position.y)}`] : [],
    }
    const offline = condition === 'sem-conexao' ? { offline: true } : {}
    const recording = videoDir ? { recordVideo: { dir: videoDir, size: videoSize(viewport) } } : {}
    if (profileDir) {
      const context = await chromium.launchPersistentContext(profileDir, { ...options, args: [...options.args, KEEP_SESSION], viewport, ...recording, ...offline, ignoreDefaultArgs: PROFILE_KEEPS })
      const self = new ExternalBrowser(null, context, viewport, () => Promise.reject(new Error('O perfil tem uma sessão só.')), null, null, condition)
      // A sessão é a da pessoa: um cenário novo não a apaga.
      self.reset = undefined
      context.on('close', () => self.onClosed?.())
      try {
        await self.start()
        self.userAgent = await self.page.evaluate<string>('navigator.userAgent')
        return self
      } catch (error) {
        await context.close()
        throw error
      }
    }
    const browser = await type.launch(options)
    try {
      const newContext = async (kept?: SessionState) => {
        const context = await browser.newContext({
          viewport,
          ...recording,
          ...offline,
          ...(kept ? { storageState: kept } : login ? { storageState: { cookies: [], origins: login.origins } } : {}),
        })
        if (kept) return context
        // Um a um: um cookie que este navegador recusa não pode derrubar os outros.
        await Promise.all((login?.cookies ?? []).map((cookie) => context.addCookies([cookie]).catch(() => {})))
        return context
      }
      const self = new ExternalBrowser(browser, await newContext(), viewport, newContext, null, null, condition)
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
    // No perfil, uma aba restaurada também é uma página nova, e só as que a página atual abre interessam.
    if (this.browser) context.on('page', (page) => this.context === context && this.attach(page))
    const page = await this.freshPage()
    // O Firefox e o WebKit não avisam quando ignoram o pedido.
    if (this.condition === 'sem-conexao' && (await page.evaluate<boolean>('navigator.onLine'))) throw new Error('Este navegador não aceitou a condição Sem conexão.')
  }

  /** Página em branco. No perfil, fecha as abas que voltaram da última vez, que se acumulariam. */
  private async freshPage(): Promise<Page> {
    const page = this.work?.page ?? (await this.context.newPage())
    this.attach(page)
    await this.limited
    if (this.own) await page.setViewportSize(this.viewport)
    else if (!this.browser) await Promise.all(this.context.pages().map((other) => other !== page && other.close().catch(() => {})))
    return page
  }

  reset?: (() => Promise<void>) | undefined = async () => {
    const old = this.context
    // A sessão nova assume antes de a antiga fechar: a janela não fica sem página.
    this.context = await this.newContext(this.kept)
    this.rules = []
    this.delayed.clear()
    await this.start()
    await old.close()
    this.entries.clear()
    this.pending.clear()
    this.network = []
    this.tagLog.clear()
    this.errors = []
  }

  async keepSession(): Promise<void> {
    if (this.reset) this.kept = await this.context.storageState({ indexedDB: true })
  }

  focus(): Promise<void> {
    return this.page.bringToFront()
  }

  async close(): Promise<void> {
    this.onClosed = null
    if (this.work) return this.work.close()
    if (!this.browser) {
      // `video` continua sendo o da página do teste.
      const { page } = this
      await this.freshPage().catch(() => {})
      this.page = page
    }
    // Fechar antes a sessão termina de escrever o vídeo.
    await this.context.close().catch(() => {})
    await this.browser?.close().catch(() => {})
  }

  /** Vídeo da página atual. O arquivo só fica completo depois de `close`. */
  get video(): Video | null {
    return this.page.video()
  }

  async simulate(rules: Simulation[]): Promise<void> {
    // No navegador da pessoa, a simulação vale só para as abas deste trabalho.
    const places = this.own ? [...this.own] : [this.context]
    if (!rules.length && this.rules.length) await Promise.all(places.map((place) => place.unrouteAll({ behavior: 'ignoreErrors' })))
    // O filtro vê cada chamada na hora em que ela sai, então a lista pode mudar sem registrar de novo.
    if (rules.length && !this.rules.length) await Promise.all(places.map((place) => this.route(place)))
    this.rules = rules
  }

  private route(place: Page | BrowserContext) {
    return place.route('**/*', (route) => void this.answer(route).catch(() => {}))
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

  /** Limita a velocidade da página, dos workers e dos quadros de outros sites. Cortar a rede é uma opção da própria sessão. */
  private async limit(page: Page): Promise<void> {
    if (!this.condition || this.condition === 'sem-conexao') return
    const slow = async (target: Page | Frame) => {
      const cdp = await this.context.newCDPSession(target)
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', NETWORK_SPEED[this.condition])
    }
    // Só um quadro de outro site é um alvo à parte. Os do mesmo site já seguem a página.
    page.on('framenavigated', (frame) => frame.parentFrame() && void slow(frame).catch(() => {}))
    await slow(page)
  }

  private attach(page: Page): void {
    if (this.page === page) return
    this.page = page
    this.limited = this.limit(page)
    this.limited.catch(() => {})
    if (this.own) {
      this.own.add(page)
      if (this.rules.length) void this.route(page).catch(() => {})
    }
    page.on('close', () => {
      this.own?.delete(page)
      const left = this.own ? [...this.own].at(-1) : this.context.pages().at(-1)
      if (!left) this.onClosed?.()
      else if (this.page === page) this.page = left
    })
    if (!this.browser) page.on('popup', (popup) => this.attach(popup))
    page.on('dialog', (dialog) => void dialog.accept().catch(() => {}))
    page.on('console', (message) => message.type() === 'error' && this.logError(message.text(), page.url()))
    page.on('pageerror', (error) => this.logError(error.message, page.url()))
    page.on('request', (request) => this.onRequest(request, page.url()))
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

  private logError(text: string, page: string): void {
    this.errors.push({ text: text.slice(0, 4000), page })
    if (this.errors.length > 50) this.errors.shift()
  }

  private onRequest(request: Request, page: string): void {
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
    this.pageOf.set(entry, page)
    this.tagLog.add(entry)
    if (this.network.length > MAX_ENTRIES) dropOldest(this.network)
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
        if (entry.type === 'script') this.scripts.set(entry, response)
        const type = entry.responseHeaders['content-type'] ?? ''
        if ((isData(entry.type) || entry.type === 'document' || hasFailed(entry)) && !/^(image|font|audio|video)\//.test(type)) {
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

  async checkSecurity(): Promise<SecurityReport> {
    return analyze({
      evaluate: (expression) => this.evaluate(expression),
      network: this.network,
      cookies: (url) => this.context.cookies(url),
      script: async (entry) => (await this.scripts.get(entry)?.text()) ?? null,
    })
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

  async open(url: string, _signal?: AbortSignal, patience = PAGE_TIMEOUT): Promise<void> {
    try {
      await this.page.goto(normalizeUrl(url), { waitUntil: 'load', timeout: patience })
    } catch (error) {
      if ((error as Error).name === 'TimeoutError') throw new Error(`A página não abriu em ${patience / 1000} segundos.`)
      throw new Error(`A página não abriu (${(error as Error).message.split('\n')[0]}).${this.condition === 'sem-conexao' ? ` ${OFFLINE_NOTE}` : ''}`)
    }
  }

  evaluate<T>(expression: string): Promise<T> {
    return this.page.evaluate<T>(expression)
  }

  click(x: number, y: number, count: 1 | 2 = 1): Promise<void> {
    return this.page.mouse.click(x, y, { clickCount: count })
  }

  hover(x: number, y: number): Promise<void> {
    return this.page.mouse.move(x, y)
  }

  async hold(x: number, y: number): Promise<void> {
    await this.page.mouse.move(x, y)
    await this.page.mouse.down()
  }

  async drop(x: number, y: number): Promise<void> {
    // Um salto só não basta: a página reconhece o arrasto pelo caminho do mouse.
    await this.page.mouse.move(x, y, { steps: DRAG_STEPS })
    await this.page.mouse.move(x, y)
    await this.page.mouse.up()
  }

  async putFile(path: string): Promise<void> {
    const field = (await this.page.evaluateHandle('window.__sentinelTarget')) as ElementHandle
    await field.setInputFiles(path)
  }

  insertText(text: string): Promise<void> {
    return this.page.keyboard.insertText(text)
  }

  pressKey(key: string): Promise<void> {
    return this.page.keyboard.press(key)
  }

  async leave(): Promise<void> {
    const others = this.own ? this.own.size : this.context.pages().length
    if (others > 1) await this.page.close()
    else await this.page.goBack({ waitUntil: 'commit', timeout: 5_000 }).catch(() => {})
  }

  async fetch(request: ApiRequest, signal: AbortSignal, patience = PAGE_TIMEOUT, follow?: (url: string) => void) {
    return inCondition(this.condition, signal, patience, async () => {
      let [url, method, body, headers] = [requestUrl(request.url, this.url), request.method, request.body, headersOf(request)]
      const send = () =>
        this.context.request.fetch(url, {
          method,
          signal,
          timeout: patience,
          headers,
          ...(body ? { data: body } : {}),
          ...(follow ? { maxRedirects: 0 } : {}),
        })
      let response = await send()
      for (let hops = 0; follow && hops < 20; hops++) {
        const next = /^30[12378]$/.test(String(response.status())) && URL.parse(response.headers()['location'] ?? '', url)
        if (!next) break
        follow(next.href)
        const { origin } = new URL(url)
        // Como um navegador: só um POST redirecionado, ou qualquer 303, vira GET sem corpo, e a credencial não passa para outro servidor.
        if (response.status() === 303 ? !/^(GET|HEAD)$/i.test(method) : /^30[12]$/.test(String(response.status())) && /^POST$/i.test(method)) [method, body, headers] = ['GET', undefined, Object.fromEntries(Object.entries(headers).filter(([name]) => !/^content-/i.test(name)))]
        if (next.origin !== origin) headers = Object.fromEntries(Object.entries(headers).filter(([name]) => !/^(authorization|cookie)$/i.test(name)))
        url = next.href
        response = await send()
      }
      return { status: response.status(), body: (await response.text()).slice(0, MAX_RESPONSE) }
    })
  }

  detail(requestId: number): NetworkDetail | null {
    return this.network.find((entry) => entry.id === requestId) ?? null
  }

  tags(since: number): TagEvent[] {
    return this.tagLog.list(since)
  }

  unseen: BrowserPort['unseen'] = null
  /** Endereço aberto quando cada chamada começou. */
  private pageOf = new WeakMap<object, string>()

  failures(): NetworkDetail[] {
    return this.network.filter((entry) => hasFailed(entry) && !isUnseen(this.unseen, this.pageOf.get(entry) ?? '', entry))
  }

  consoleErrors(): string[] {
    return this.errors.filter(({ page }) => !isUnseen(this.unseen, page)).slice(-10).map(({ text }) => text)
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
