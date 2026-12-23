import type { ChildProcess } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import type { Adb } from './adb'

const SERVER = 'io.appium.uiautomator2.server'
const TEST = `${SERVER}.test`
const RUNNER = `${TEST}/androidx.test.runner.AndroidJUnitRunner`

export interface HelperFiles {
  version: string
  server: string
  test: string
}

/**
 * Auxiliar instalado no celular (UiAutomator2 server, do projeto Appium): lê os elementos, toca e digita com acentos.
 * O SentinelQA fala com ele direto, por uma porta deste computador ligada ao cabo.
 */
export class Helper {
  private process: ChildProcess | null = null
  private base = ''
  private port = ''
  private queue: Promise<unknown> = Promise.resolve()
  onExit: () => void = () => {}

  constructor(
    private adb: Adb,
    private serial: string,
    private files: HelperFiles,
  ) {}

  async start(): Promise<void> {
    await this.install()
    // Um auxiliar que ficou aberto responderia no lugar do novo até o Android encerrá-lo.
    await this.adb.run(['-s', this.serial, 'shell', 'am', 'force-stop', SERVER])
    const child = this.adb.spawn(['-s', this.serial, 'shell', 'am', 'instrument', '-w', '-e', 'disableAnalytics', 'true', RUNNER])
    this.process = child
    let output = ''
    child.stdout?.on('data', (data: Buffer) => (output = (output + data.toString('utf8')).slice(-2000)))
    child.once('error', () => this.onExit())
    child.once('exit', () => this.process === child && this.onExit())
    this.port = (await this.adb.run(['-s', this.serial, 'forward', 'tcp:0', 'tcp:6790'])).trim()
    if (!/^\d+$/.test(this.port)) throw new Error('Não foi possível ligar este computador ao celular.')
    const root = `http://127.0.0.1:${this.port}`
    const until = Date.now() + 45_000
    for (;;) {
      if (child.exitCode !== null) throw new Error(`O auxiliar não abriu no celular. ${/(?:INSTRUMENTATION_FAILED|Error|Exception)[^\r\n]*/.exec(output)?.[0] ?? ''}`.trim())
      const ready = await fetch(`${root}/status`, { signal: AbortSignal.timeout(3000) }).then((response) => response.ok, () => false)
      if (ready) break
      if (Date.now() > until) throw new Error('O auxiliar não respondeu no celular. Desbloqueie a tela e tente de novo.')
      await sleep(300)
    }
    const created = (await this.send(root, 'POST', '/session', { capabilities: { alwaysMatch: { platformName: 'Android' }, firstMatch: [{}] } })) as { sessionId: string }
    this.base = `${root}/session/${created.sessionId}`
    // Uma tela com animação sem fim nunca fica parada: espera pouco e segue.
    await this.call('POST', '/appium/settings', { settings: { waitForIdleTimeout: 200 } })
  }

  private async install(): Promise<void> {
    const at = ['-s', this.serial]
    const versions = await Promise.all([SERVER, TEST].map((name) => this.adb.run([...at, 'shell', 'dumpsys', 'package', name])))
    if (versions[0]!.includes(`versionName=${this.files.version}`) && /versionName=/.test(versions[1]!)) return
    const install = async () => {
      for (const file of [this.files.server, this.files.test]) await this.adb.run([...at, 'install', '-r', '-g', file], 120_000)
    }
    try {
      await install()
    } catch (error) {
      // O Appium pode ter instalado o mesmo auxiliar com outra assinatura ou versão. Ele não guarda dados da pessoa.
      if (!/UPDATE_INCOMPATIBLE|VERSION_DOWNGRADE|INCONSISTENT_CERTIFICATES/.test((error as Error).message)) throw new Error(installProblem((error as Error).message))
      await this.uninstall()
      await install()
    }
  }

  async uninstall(): Promise<void> {
    for (const name of [TEST, SERVER]) await this.adb.run(['-s', this.serial, 'uninstall', name]).catch(() => {})
  }

  async stop(): Promise<void> {
    const child = this.process
    this.process = null
    child?.kill()
    // Encerrar o comando no computador não encerra o auxiliar no celular.
    await Promise.all([
      this.adb.run(['-s', this.serial, 'shell', 'am', 'force-stop', SERVER], 5000).catch(() => {}),
      this.port && this.adb.run(['-s', this.serial, 'forward', '--remove', `tcp:${this.port}`], 5000).catch(() => {}),
    ])
  }

  /** Um pedido por vez: o celular não lê a tela e toca nela ao mesmo tempo. */
  call(method: 'GET' | 'POST', path: string, body?: object): Promise<unknown> {
    const next = this.queue.then(() => this.send(this.base, method, path, body))
    this.queue = next.catch(() => {})
    return next
  }

  private async send(root: string, method: string, path: string, body?: object): Promise<unknown> {
    let response: Response
    try {
      response = await fetch(root + path, {
        method,
        ...(body ? { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } } : {}),
        signal: AbortSignal.timeout(30_000),
      })
    } catch {
      throw new Error('O celular parou de responder.')
    }
    const { value } = (await response.json().catch(() => ({ value: null }))) as { value: { error?: string; message?: string } | null }
    if (!response.ok) throw new Error(value?.message?.split('\n')[0] || 'O celular recusou o pedido.')
    return value
  }

  source = () => this.call('GET', '/source') as Promise<string>

  tap = (x: number, y: number) => this.call('POST', '/appium/gestures/click', { offset: { x, y } })
  hold = (x: number, y: number) => this.call('POST', '/appium/gestures/long_click', { offset: { x, y }, duration: 800 })

  /** Esvazia o campo em foco. */
  clear = async () => {
    const found = (await this.call('GET', '/element/active')) as Record<string, string>
    await this.call('POST', `/element/${Object.values(found)[0]}/clear`)
  }

  /** Troca o texto do campo em foco. Aceita qualquer letra, ao contrário do teclado do adb. */
  async setText(text: string): Promise<void> {
    const found = (await this.call('GET', '/element/active')) as Record<string, string>
    await this.call('POST', `/element/${Object.values(found)[0]}/value`, { text, replace: true })
  }
}

/** Traduz a recusa do Android para o que a pessoa pode fazer. */
export function installProblem(output: string): string {
  if (/USER_RESTRICTED|ABORTED|VERIFICATION_FAILURE|VERIFICATION_TIMEOUT/.test(output))
    return 'O celular recusou a instalação. Veja se há um aviso na tela dele e se Instalar via USB está ligado.'
  if (/INSUFFICIENT_STORAGE/.test(output)) return 'O celular não tem espaço para instalar.'
  if (/OLDER_SDK/.test(output)) return 'Este aplicativo pede uma versão do Android mais nova que a do celular.'
  if (/NO_MATCHING_ABIS/.test(output)) return 'Este APK não foi feito para o processador deste aparelho. Peça ao time a versão certa.'
  if (/MISSING_SPLIT/.test(output)) return 'Este APK é só uma parte do aplicativo. Peça ao time o APK completo, chamado de universal.'
  if (/NO_CERTIFICATES/.test(output)) return 'Este APK não está assinado, e o Android só instala aplicativos assinados.'
  const code = /INSTALL_\w+/.exec(output)?.[0]
  return code ? `O celular recusou a instalação (${code}).` : output.split('\n')[0]! || 'O celular não respondeu.'
}
