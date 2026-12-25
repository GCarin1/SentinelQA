import { execFile, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { rm, statfs } from 'node:fs/promises'
import { cpus, totalmem } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { EMULATOR, NO_EMULATOR, type EmulatorState } from '../../shared/android'
import type { Adb } from './adb'
import { downloadPackage, extractPackage, type Package, type Request } from './package'

const GOOGLE = 'https://dl.google.com/android/repository'
const NAME = 'SentinelQA'
const SYSTEM = 'system-images/android-33/google_apis/x86_64'
const GB = 1024 ** 3
/** O que baixa, o que instala e o que o Android ocupa depois de ligado. */
const ROOM = 15 * GB

export interface EmulatorPackages {
  program: Package
  system: Package
}

/** Versões conferidas com o catálogo do Google. O SHA256 impede instalar um arquivo trocado no caminho. */
const SYSTEM_IMAGE: Package = {
  url: `${GOOGLE}/sys-img/google_apis/x86_64-33_r17.zip`,
  sha256: '0455f853dcaf23e89b44f810e4b6391e8ef356326ec0e6c25b7f3f9de9ff5659',
  size: 1_707_857_511,
}
const PACKAGES: Partial<Record<NodeJS.Platform, EmulatorPackages>> = {
  win32: {
    program: { url: `${GOOGLE}/emulator-windows_x64-16970787.zip`, sha256: 'd069eab462ea1da4a18e21b0887c4f95ea240ffba26a1760db056a6f1b0c0338', size: 456_613_348 },
    system: SYSTEM_IMAGE,
  },
  linux: {
    program: { url: `${GOOGLE}/emulator-linux_x64-16970787.zip`, sha256: 'a4405349d8a9c52136ab7861e5331dc40e85574bd91cb8889a298a2ff4c52e26', size: 350_068_887 },
    system: SYSTEM_IMAGE,
  },
}

interface Options {
  /** Pasta própria: tudo o que é do emulador fica nela e some com ela. */
  folder: string
  request: Request
  adb: () => Adb | null
  onState: (state: EmulatorState) => void
  packages?: EmulatorPackages
  room?: number
  /** Quanto esperar o emulador fechar sozinho, em milissegundos. */
  patience?: number
}

/** Encerra o emulador e o que ele abriu. No Windows, a tela do Android roda em um processo filho. */
function endTree(pid: number | undefined): void {
  if (!pid) return
  if (process.platform === 'win32') return void spawn('taskkill', ['/pid', String(pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true }).once('error', () => {})
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    // Fechou neste instante.
  }
}

/** Emulador Android do SentinelQA: baixa, liga sem janela própria, desliga e remove. */
export class Emulator {
  state: EmulatorState = NO_EMULATOR
  private readonly packages: EmulatorPackages | undefined
  private work: AbortController | null = null
  private running: { exited: Promise<void>; done: boolean; pid?: number } | null = null

  constructor(private options: Options) {
    this.packages = options.packages ?? PACKAGES[process.platform]
    if (this.installed) this.state = { ...NO_EMULATOR, step: 'desligado' }
    else if (!this.packages) this.state = { ...NO_EMULATOR, step: 'indisponivel' }
  }

  private get exe(): string {
    return join(this.options.folder, 'emulator', process.platform === 'win32' ? 'emulator.exe' : 'emulator')
  }

  /** O que está instalado. Fica gravado só no fim: uma instalação pela metade não conta. */
  private get marker(): string {
    return join(this.options.folder, 'instalado.txt')
  }

  private get version(): string {
    return `${this.packages?.program.sha256}\n${this.packages?.system.sha256}`
  }

  private get installed(): boolean {
    return !!this.packages && existsSync(this.marker) && readFileSync(this.marker, 'utf8') === this.version
  }

  private update(patch: Partial<EmulatorState>): void {
    this.state = { ...this.state, ...patch }
    this.options.onState(this.state)
  }

  // ---- Instalação ----

  async install(): Promise<void> {
    if (this.state.step !== 'ausente') return
    const { packages } = this
    if (!packages) return
    const { folder, request } = this.options
    const { signal } = (this.work = new AbortController())
    this.update({ step: 'baixando', percent: 0, problem: null, virtualization: false })
    const all = packages.program.size + packages.system.size
    const progress = (step: 'baixando' | 'instalando', done: number, total: number) => {
      const percent = Math.min(99, Math.floor((done / total) * 100))
      if (percent !== this.state.percent || step !== this.state.step) this.update({ step, percent })
    }
    try {
      mkdirSync(folder, { recursive: true })
      const { bavail, bsize } = await statfs(folder)
      const room = this.options.room ?? ROOM
      if (bavail * bsize < room) {
        throw new Error(`O emulador precisa de ${Math.ceil(room / GB)} GB livres, e este disco tem ${Math.floor((bavail * bsize) / GB)} GB.`)
      }
      const program = join(folder, 'programa.zip')
      const system = join(folder, 'sistema.zip')
      const half = join(folder, 'programa.txt')
      if (!existsSync(half) || readFileSync(half, 'utf8') !== packages.program.sha256) {
        await downloadPackage(request, packages.program, program, (bytes) => progress('baixando', bytes, all), signal)
        await this.unpack(program, 'emulator', join(folder, 'emulator'), progress, signal)
        writeFileSync(half, packages.program.sha256)
      }
      // Antes do arquivo maior: sem aceleração, ele não serviria para nada.
      if (!(await this.accelerated())) return this.blocked('ausente')
      await downloadPackage(request, packages.system, system, (bytes) => progress('baixando', packages.program.size + bytes, all), signal)
      await this.unpack(system, 'x86_64', join(folder, ...SYSTEM.split('/')), progress, signal)
      writeFileSync(this.marker, this.version)
      this.update({ step: 'desligado', percent: 0 })
    } catch (error) {
      this.update({ step: 'ausente', percent: 0 })
      if (!signal.aborted) throw error
    } finally {
      this.work = null
    }
  }

  private async unpack(zip: string, root: string, target: string, progress: (step: 'instalando', done: number, total: number) => void, signal: AbortSignal): Promise<void> {
    const partial = `${target}.novo`
    await rm(partial, { recursive: true, force: true })
    await extractPackage(zip, root, partial, (done, total) => progress('instalando', done, total), signal)
    await rm(target, { recursive: true, force: true })
    renameSync(partial, target)
    rmSync(zip)
  }

  /** Interrompe o download. O que já veio fica guardado para continuar depois. */
  cancel(): void {
    this.work?.abort()
  }

  async remove(before?: Promise<void>): Promise<void> {
    this.cancel()
    await this.turnOff(before)
    await rm(this.options.folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
    this.update({ ...NO_EMULATOR })
  }

  // ---- Uso ----

  /** Quem pede a emulação lenta, sem aceleração, pela variável do próprio Google, sabe o que está fazendo. */
  private get slow(): boolean {
    return process.env['ANDROID_I_WANT_MY_TCG'] === 'yes'
  }

  private accelerated(): Promise<boolean> {
    if (this.slow) return Promise.resolve(true)
    return new Promise((resolve) => execFile(this.exe, ['-accel-check'], { timeout: 30_000, windowsHide: true }, (error) => resolve(!error)))
  }

  private blocked(step: 'ausente' | 'desligado'): void {
    this.update({ step, percent: 0, virtualization: true })
  }

  /** O aparelho virtual, criado na primeira vez. */
  private device(): string {
    const { folder } = this.options
    const home = join(folder, 'avd')
    const at = join(home, `${NAME}.avd`)
    // O emulador só reconhece a pasta como a do Android se estas duas existirem.
    for (const name of ['platforms', 'platform-tools']) mkdirSync(join(folder, name), { recursive: true })
    mkdirSync(at, { recursive: true })
    writeFileSync(join(home, `${NAME}.ini`), `avd.ini.encoding=UTF-8\npath=${at}\ntarget=android-33\n`)
    writeFileSync(
      join(at, 'config.ini'),
      Object.entries({
        'avd.ini.encoding': 'UTF-8',
        'abi.type': 'x86_64',
        'tag.id': 'google_apis',
        'image.sysdir.1': `${SYSTEM}/`,
        'hw.cpu.arch': 'x86_64',
        'hw.cpu.ncore': Math.max(2, Math.min(4, Math.floor(cpus().length / 2))),
        'hw.ramSize': totalmem() > 12 * GB ? 3072 : 2048,
        'hw.lcd.width': 720,
        'hw.lcd.height': 1600,
        'hw.lcd.density': 320,
        'hw.gpu.enabled': 'yes',
        'hw.gpu.mode': 'auto',
        'hw.keyboard': 'yes',
        'disk.dataPartition.size': 6 * GB,
      }).map(([key, value]) => `${key}=${value}\n`).join(''),
    )
    return home
  }

  /** Liga e espera o Android responder. Devolve se ele ficou pronto. */
  async turnOn(): Promise<boolean> {
    if (this.state.step !== 'desligado') return false
    const adb = this.options.adb()
    if (!adb) throw new Error('Falta a ferramenta do Android.')
    this.update({ step: 'ligando', problem: null, virtualization: false })
    if (!(await this.accelerated())) return this.blocked('desligado'), false
    // O emulador se apresenta ao serviço do adb, que precisa já estar aberto.
    await adb.devices().catch(() => [])
    try {
      this.launch()
    } catch (error) {
      // Disco cheio ou pasta bloqueada: sem isto, a tela ficaria em "Ligando" para sempre.
      this.update({ step: 'desligado' })
      throw error
    }
    const until = Date.now() + (this.slow ? 40 : 6) * 60_000
    // Lido por função: o estado muda enquanto se espera.
    const starting = () => this.state.step === 'ligando'
    while (starting()) {
      if (/^1/.test(await adb.run(['-s', EMULATOR, 'shell', 'getprop sys.boot_completed'], 10_000).catch(() => ''))) {
        if (!starting()) return false
        this.update({ step: 'ligado' })
        return true
      }
      if (Date.now() > until) {
        void this.turnOff().catch(() => {})
        throw new Error('O emulador demorou demais para ligar. Feche outros programas pesados e tente de novo.')
      }
      await sleep(1500)
    }
    return false
  }

  private launch(): void {
    const { folder } = this.options
    const child = spawn(this.exe, ['-avd', NAME, '-port', EMULATOR.split('-')[1]!, '-no-window', '-no-audio', '-no-boot-anim', '-no-metrics', '-crash-report-mode', 'never', '-gpu', 'auto', ...(this.slow ? ['-accel', 'off'] : [])], {
      env: { ...process.env, ANDROID_AVD_HOME: this.device(), ANDROID_SDK_ROOT: folder, ANDROID_HOME: folder },
      stdio: 'ignore',
      windowsHide: true,
      // Ao fechar, ele ainda guarda o estado para ligar rápido depois, mesmo que o SentinelQA já tenha saído.
      detached: true,
    })
    child.unref()
    const running = { done: false, exited: Promise.resolve(), pid: child.pid }
    running.exited = new Promise<void>((resolve) => child.once('exit', resolve).once('error', () => resolve())).then(() => {
      running.done = true
      if (this.running !== running) return
      this.running = null
      this.offAt = Date.now()
      const early = this.state.step === 'ligando'
      this.update({ step: 'desligado', ...(early && { problem: 'O emulador fechou antes de ligar. O antivírus ou a empresa pode bloqueá-lo.' }) })
    })
    this.running = running
  }

  private offAt = 0
  /** Um emulador que ficou aberto de outra vez volta a ser nosso. */
  adopt(): void {
    // Logo depois de desligar, o adb ainda pode mostrar o que já saiu.
    if (Date.now() - this.offAt < 5000) return
    if (this.state.step === 'desligado' && !this.running) this.update({ step: 'ligado', problem: null })
  }

  /** O que foi adotado não tem processo nosso para avisar que fechou: some só da lista do adb. */
  gone(): void {
    if (this.state.step === 'ligado' && !this.running) this.update({ step: 'desligado' })
  }

  /** Avisa que está desligando já no início, para ninguém voltar a usá-lo enquanto `before` termina. */
  async turnOff(before?: Promise<void>): Promise<void> {
    const adb = this.options.adb()
    if (!adb || !['ligado', 'ligando'].includes(this.state.step)) return
    const { running } = this
    this.update({ step: 'desligando' })
    await before
    await adb.run(['-s', EMULATOR, 'emu', 'kill'], 10_000).catch(() => '')
    const patience = this.options.patience ?? 60_000
    const until = Date.now() + patience
    if (running) {
      const left = (ms: number) => Promise.race([running.exited, sleep(ms, undefined, { ref: false })])
      await left(patience)
      if (!running.done) {
        endTree(running.pid)
        await left(10_000)
      }
      if (!running.done) {
        // Dizer "desligado" com ele aberto levaria a ligar um segundo no mesmo lugar.
        this.update({ step: 'ligado' })
        throw new Error('O emulador não fechou. Encerre o processo do emulador no gerenciador de tarefas e tente de novo.')
      }
    } else while (Date.now() < until && (await adb.devices().catch(() => [])).some(({ serial }) => serial === EMULATOR)) await sleep(500)
    this.offAt = Date.now()
    if (this.state.step === 'desligando') this.update({ step: 'desligado' })
  }

  /** O SentinelQA está fechando: só pede o desligamento. O emulador ainda guarda o estado sozinho. */
  leave(): void {
    this.cancel()
    if (['ligado', 'ligando'].includes(this.state.step)) this.options.adb()?.send(['-s', EMULATOR, 'emu', 'kill'])
  }
}
