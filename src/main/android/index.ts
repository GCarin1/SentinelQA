import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import {
  ANDROID_KEYS,
  focusedField,
  handsOff,
  isPackage,
  mapFiles,
  EMULATOR,
  EMULATOR_NAME,
  NO_ANDROID,
  readScreen,
  screenFile,
  ScreenMapper,
  type AndroidApp,
  type AndroidDevice,
  type AndroidFrame,
  type AndroidInput,
  type AndroidState,
  type AppScreen,
  type Box,
} from '../../shared/android'
import { checkApp, type AppCheck, type Pixels } from '../../shared/app-accessibility'
import { NO_IMAGE, readFront } from '../../shared/app-bug'
import { Adb, downloadTool, findTool, shellQuote } from './adb'
import { apkPackage } from './apk'
import { Emulator } from './emulator'
import type { Phone } from './driver'
import { AppTags } from './tags'
import type { AppTagsState } from '../../shared/analytics'
import type { Draft } from '../../shared/types'
import type { Request } from './package'
import { Helper, installProblem, type HelperFiles } from './helper'
import { AppNetwork, type NetworkOptions } from './network'
import { AppReporter, CrashWatch, type AppShot, WINDOWS, type Closed, type Taken } from './report'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47])
const LAUNCHER = 'android.intent.category.LAUNCHER'

interface Options {
  /** Onde a ferramenta baixada fica. */
  folder: string
  emulatorFolder: string
  files: () => HelperFiles
  request: Request
  /** Reduz a captura para mostrar na janela. */
  /** Os pontos da imagem, para medir as cores. */
  toPixels(png: Buffer): Pixels
  toFrame: (png: Buffer) => AndroidFrame
  /** A imagem inteira, sem reduzir, no formato da tela guardada em um teste. */
  toJpeg: (png: Buffer) => Buffer
  /** Só o elemento, em PNG. */
  crop: (png: Buffer, box: Box) => string | null
  /** Tira de um texto as senhas de teste salvas. */
  clean: (text: string) => string
  masked: () => boolean
  onState: (state: AndroidState) => void
  onFrame: (frame: AndroidFrame) => void
  onTags: (state: AppTagsState) => void
  onNotice: (text: string) => void
  network: Omit<NetworkOptions, 'onState' | 'record'>
}

/** Não há como usar o celular agora. O teste fica sem executar, o que não é uma falha dele. */
export class PhoneUnavailable extends Error {}

export type InstallResult = { app: AndroidApp } | { conflict: string }

/** Celular Android ligado ao computador: conexão, tela espelhada, toque, inspeção e mapa das telas. */
export class Android {
  readonly emulator: Emulator
  readonly network: AppNetwork
  state: AndroidState = NO_ANDROID
  private adb: Adb | null
  private helper: Helper | null = null
  /** Muda a cada conexão: o que ficou da anterior percebe e para. */
  private epoch = 0
  private watching = false
  private polling = false
  private leaving: NodeJS.Timeout | undefined
  private failures = 0
  private connectedAt = 0
  private actions: Promise<unknown> = Promise.resolve()
  private lastApk: string | null = null
  private mapper: ScreenMapper | null = null
  private images = new Map<number, Buffer>()
  private written = new Set<string>()
  private looks = 0
  private onLost: () => void = () => {}
  readonly reporter = new AppReporter({
    shell: (command) => this.shell(command),
    describe: (name) => this.describe(name),
    chosen: () => this.state.app?.package ?? null,
    device: () => this.deviceName,
    toFrame: (png) => this.options.toFrame(png),
    crop: (png, box) => this.options.crop(png, box),
    clean: (text) => this.options.clean(text),
  })
  readonly tags = new AppTags((command) => this.shell(command), (state) => this.options.onTags(state))
  readonly crashes = new CrashWatch({ shell: (command) => this.shell(command), png: () => this.png() }, this.reporter, () => {
    const { closed } = this.crashes
    this.update({ crash: closed && { package: closed.package, at: closed.at } })
  })
  /** Vê cada ação da pessoa antes e depois de ela acontecer. */
  intercept: ((input: AndroidInput, act: () => Promise<void>) => Promise<void>) | null = null

  constructor(private options: Options) {
    const path = findTool(options.folder)
    this.adb = path ? new Adb(path) : null
    this.emulator = new Emulator({ folder: options.emulatorFolder, request: options.request, adb: () => this.adb, onState: (emulator) => this.update({ emulator }) })
    this.network = new AppNetwork({ ...options.network, record: join(options.folder, 'rede.json'), onState: (network) => this.update({ network }) })
    this.state = { ...NO_ANDROID, tool: path ? 'pronta' : 'ausente', emulator: this.emulator.state }
  }

  private update(patch: Partial<AndroidState>): void {
    this.state = { ...this.state, ...patch }
    this.options.onState(this.state)
  }

  private get connected(): boolean {
    return this.state.link === 'conectado'
  }

  private need(): { adb: Adb; helper: Helper; at: string[] } {
    if (!this.adb || !this.helper || !this.connected) throw new Error('Nenhum celular conectado.')
    return { adb: this.adb, helper: this.helper, at: ['-s', this.state.serial!] }
  }

  private shell(command: string, timeout?: number): Promise<string> {
    const { adb, at } = this.need()
    return adb.run([...at, 'shell', command], timeout)
  }

  // ---- Conexão ----

  async download(): Promise<void> {
    if (this.state.tool !== 'ausente') return
    this.update({ tool: 'baixando', percent: 0 })
    try {
      this.adb = new Adb(await downloadTool(this.options.request, this.options.folder, (percent) => percent !== this.state.percent && this.update({ percent })))
      this.update({ tool: 'pronta' })
    } catch (error) {
      this.update({ tool: 'ausente' })
      throw error
    }
    if (this.watching) void this.poll()
  }

  /** Liga o emulador e passa a usá-lo, se ninguém estiver com o celular. */
  async openEmulator(): Promise<void> {
    if (!(await this.emulator.turnOn())) return
    if (this.state.busy || this.state.map?.running) return
    await this.connect(EMULATOR)
    if (!this.watching) this.leave()
  }

  async closeEmulator(remove = false): Promise<void> {
    if (this.state.serial === EMULATOR) {
      this.free()
      this.release()
      this.forget()
      this.update({ serial: null, app: null, problem: null })
    }
    await (remove ? this.emulator.remove(this.stopping) : this.emulator.turnOff(this.stopping))
  }

  /** A página do aplicativo está à vista. Fora dela, a conexão é solta depois de um tempo. */
  watch(on: boolean): void {
    this.watching = on
    clearTimeout(this.leaving)
    if (on) {
      this.options.onState(this.state)
      void this.poll()
      if (this.connected) void this.mirror(this.epoch)
      if (this.connected) void this.guard(this.epoch)
    } else {
      this.crashes.pause()
      this.leave()
    }
  }

  private get wanted(): boolean {
    return this.watching || !!this.state.map?.running || this.state.busy !== null || this.state.network.step !== 'desligada'
  }

  private leave(): void {
    clearTimeout(this.leaving)
    this.leaving = setTimeout(() => !this.wanted && this.release(), 60_000)
  }

  // ---- Reserva ----

  /** Um teste ou uma gravação por vez usa o celular. Devolve como liberar. */
  use(busy: NonNullable<AndroidState['busy']>, onLost: () => void): () => void {
    this.free()
    this.forget()
    this.onLost = onLost
    this.update({ busy, attending: false })
    return () => {
      this.onLost = () => {}
      this.update({ busy: null, attending: false })
      void this.tags.quiet()
      if (!this.watching) this.leave()
    }
  }

  /** Avisa quem está com o celular, se houver alguém. */
  free(): void {
    const { busy, map } = this.state
    if (busy === 'teste') throw new PhoneUnavailable('Um teste está usando o celular. Espere terminar.')
    if (busy === 'agente') throw new PhoneUnavailable('Um agente está usando o celular. Espere terminar ou interrompa.')
    if (busy) throw new PhoneUnavailable('Termine a gravação no aplicativo antes.')
    if (map?.running) throw new PhoneUnavailable('Termine o mapa antes.')
  }

  /** O agente parou para a pessoa usar o celular, ou voltou a trabalhar. */
  attend(on: boolean): void {
    if (this.state.busy === 'agente') this.update({ attending: on })
  }

  /** Conecta, se for preciso. A reserva mantém a busca de aparelhos ligada. */
  async ready(signal: AbortSignal): Promise<void> {
    if (!this.adb) throw new PhoneUnavailable('Falta a ferramenta do Android. Baixe-a na página Aplicativo.')
    if (this.connected) return
    this.failures = 0
    this.update({ problem: null })
    const before = this.looks
    void this.poll()
    while (!this.connected) {
      if (signal.aborted) throw signal.reason
      const { problem, devices, link } = this.state
      if (problem) throw new PhoneUnavailable(problem)
      // A primeira busca pode ter começado antes do pedido.
      if (this.looks > before + 1 && link !== 'conectando' && !devices.some(({ state }) => state === 'pronto'))
        throw new PhoneUnavailable(devices.some(({ state }) => state === 'sem-autorizacao') ? 'O celular espera a autorização deste computador.' : 'Nenhum aparelho conectado.')
      await sleep(150)
    }
  }

  /** Modelo e versão, para o resultado de um teste. */
  get deviceName(): string {
    const { devices, serial, android } = this.state
    return `${devices.find((device) => device.serial === serial)?.model ?? 'Android'}, Android ${android}`
  }

  /** Nada do que foi visto no celular fica para um relato. */
  private forget(): void {
    this.reporter.hold(null)
    this.crashes.forget()
  }

  setPicking(picking: boolean): void {
    if (this.state.picking !== picking) this.update({ picking })
  }

  /** Espera o que a pessoa já pediu ao celular. */
  async idle(): Promise<void> {
    await this.actions
  }

  readonly phone: Phone = {
    read: async () => readScreen(await this.need().helper.source(), true),
    tap: (x, y) => this.act({ type: 'tocar', x, y }),
    hold: (x, y) => this.act({ type: 'segurar', x, y }),
    swipe: (from, to, ms) => this.act({ type: 'arrastar', from, to, ms }),
    key: async (code) => void (await this.shell(`input keyevent ${code}`)),
    setText: (text) => (text ? this.need().helper.setText(text) : this.need().helper.clear()),
    hideKeyboard: async () => {
      const shown = await this.shell("dumpsys input_method | grep -E 'mInputShown|mIsInputViewShown' || true")
      if (!/mInputShown=true/.test(shown) || /mIsInputViewShown=false/.test(shown)) return false
      // Com o teclado aberto, Voltar só o fecha.
      await this.shell('input keyevent 4')
      return true
    },
    launch: (name, clear) => this.launch(name, clear),
    process: async (name) => {
      const pid = (await this.shell(`pidof ${name} || true`)).trim()
      this.tags.known(name, pid)
      return pid
    },
    tags: (name, since) => this.tags.read(name, since),
  }

  /** A falha de um teste. A imagem só vem quando a tela é mesmo do aplicativo. */
  async failure(app: string, age: number): Promise<{ image: Buffer | null; shot: AppShot }> {
    const shot = await this.shoot().then((taken) => this.reporter.check(taken, app, age)).catch(() => this.reporter.unseen(app))
    return { image: shot.png && this.options.toJpeg(shot.png), shot }
  }

  private async launch(name: string, clear: boolean): Promise<number> {
    const entry = await this.entry(name)
    if (clear) await this.wipe(name)
    else await this.shell(`am force-stop ${name}`)
    const at = await this.tags.prepare()
    await this.begin(entry)
    this.update({ app: await this.describe(name) })
    return at
  }

  private async poll(): Promise<void> {
    if (this.polling || !this.adb) return
    this.polling = true
    try {
      while (this.wanted) {
        try {
          await this.look()
        } catch (error) {
          this.update({ problem: (error as Error).message })
        }
        this.looks++
        await sleep(2000)
      }
    } finally {
      this.polling = false
    }
  }

  private async look(): Promise<void> {
    const devices = (await this.adb!.devices()).map((device) => (device.serial === EMULATOR ? { ...device, model: EMULATOR_NAME } : device))
    // O emulador some por instantes enquanto recebe o certificado.
    if (this.state.network.step === 'ligando') return
    if (devices.some(({ serial, state }) => serial === EMULATOR && state === 'pronto')) this.emulator.adopt()
    else if (!devices.some(({ serial }) => serial === EMULATOR)) this.emulator.gone()
    if (JSON.stringify(devices) !== JSON.stringify(this.state.devices)) this.update({ devices })
    const { serial, link } = this.state
    // O emulador aparece para o adb bem antes de o Android dele responder. No Mac, o que está nessa porta é da pessoa.
    const usable = (device: AndroidDevice) => device.state === 'pronto' && (device.serial !== EMULATOR || ['ligado', 'indisponivel'].includes(this.emulator.state.step))
    const mine = devices.find((device) => device.serial === serial && usable(device))
    if (serial && (link === 'conectado' || link === 'conectando')) {
      if (!mine) this.drop()
      return
    }
    if (link === 'caiu' && mine) return void (await this.connect(serial!))
    // Depois de uma falha, só tenta de novo quando a pessoa pede.
    if (link !== 'nenhum' || this.state.problem) return
    const first = mine ?? devices.find(usable)
    if (first) await this.connect(first.serial)
  }

  private stopping: Promise<void> = Promise.resolve()
  private close(): void {
    const { helper } = this
    this.helper = null
    // A rede vem junto: sem o SentinelQA, o celular ficaria sem internet.
    this.stopping = this.stopping.then(async () => void (await Promise.all([helper?.stop(), this.network.stop()])))
  }

  /** O cabo saiu. O mapa e o aplicativo escolhido continuam, para retomar quando ele voltar. */
  private drop(): void {
    this.epoch++
    this.close()
    this.update({ link: 'caiu' })
    this.onLost()
  }

  release(): void {
    this.epoch++
    this.close()
    if (this.state.link !== 'nenhum') this.update({ link: 'nenhum' })
  }

  async select(serial: string): Promise<void> {
    if (!this.state.devices.some((device) => device.serial === serial && device.state === 'pronto')) throw new Error('Este celular não está pronto para uso.')
    if (serial !== this.state.serial) {
      this.free()
      this.release()
      this.update({ app: null })
    }
    this.failures = 0
    await this.connect(serial)
  }

  private async connect(serial: string): Promise<void> {
    this.release()
    const epoch = ++this.epoch
    const adb = this.adb!
    if (serial !== this.state.serial) this.forget()
    this.update({ serial, link: 'conectando', problem: null })
    try {
      const helper = new Helper(adb, serial, this.options.files())
      // O encerramento do auxiliar anterior não pode alcançar o novo.
      await this.stopping
      const [sdk, release] = (await adb.run(['-s', serial, 'shell', 'getprop ro.build.version.sdk; getprop ro.build.version.release'])).split(/\r?\n/)
      if (Number(sdk) < 26) throw new Error(`Este celular usa o Android ${release?.trim()}. É preciso o 8 ou mais novo.`)
      if (epoch !== this.epoch) return
      // O que uma queda deixou para trás na última captura.
      const { network } = this
      if (network.pending(serial)) {
        await network.restore(adb, serial)
        // Ao começar uma captura, o certificado acabou de ser posto ali.
        if (serial === EMULATOR && network.state.step !== 'ligando') await network.untrust(adb, serial).catch(() => {})
      }
      this.helper = helper
      await helper.start()
      if (epoch !== this.epoch) return
      helper.onExit = () => epoch === this.epoch && this.restart()
      this.connectedAt = Date.now()
      this.update({ link: 'conectado', android: release!.trim() })
    } catch (error) {
      if (epoch !== this.epoch) return
      this.close()
      this.update({ link: 'nenhum', problem: (error as Error).message })
      return
    }
    if (this.watching) void this.mirror(epoch)
    if (this.watching) void this.guard(epoch)
    if (this.state.map?.running) void this.follow(epoch)
  }

  /** O Android pode encerrar o auxiliar para economizar memória, ou outra ferramenta tomar o lugar dele. */
  private restart(): void {
    if (Date.now() - this.connectedAt > 60_000) this.failures = 0
    if (++this.failures > 3) {
      this.release()
      this.onLost()
      this.update({ problem: 'O auxiliar fechou várias vezes no celular. Veja se outra ferramenta de testes está usando o mesmo aparelho.' })
      return
    }
    // Tirar o cabo também encerra o auxiliar: a busca de aparelhos decide o que houve.
    const reading = this.state.network.step === 'ligada'
    this.drop()
    if (reading)
      void this.stopping.then(() => {
        if (this.state.network.step === 'desligada' && !this.state.network.problem) this.network.failed('O auxiliar do SentinelQA fechou no celular e a leitura parou. Comece de novo.')
      })
  }

  // ---- Chamadas de API ----

  private networkStart: Promise<unknown> = Promise.resolve()

  startNetwork(): Promise<void> {
    const work = this.beginNetwork()
    this.networkStart = work.catch(() => {})
    return work
  }

  private async beginNetwork(): Promise<void> {
    const { app, serial, network } = this.state
    if (network.step !== 'desligada') return
    if (!app) throw new Error('Escolha um aplicativo.')
    this.free()
    const { adb } = this.need()
    const own = serial === EMULATOR && this.emulator.state.step === 'ligado'
    this.network.preparing(app.package)
    try {
      if (own) {
        // Dar o certificado ao emulador reinicia a ligação dele: solta antes e conecta de novo depois.
        this.release()
        await this.stopping
        this.network.preparing(app.package)
        const epoch = this.epoch
        await this.network.trust(adb, serial!)
        if (epoch !== this.epoch) throw new Error('A captura foi interrompida antes de começar.')
        await this.connect(serial!)
        if (!this.connected) throw new Error(this.state.problem ?? 'O emulador não voltou a responder.')
      }
      await this.network.start(adb, serial!, app.package, own)
    } catch (error) {
      if (own) await Promise.all([this.network.restore(adb, serial!).catch(() => {}), this.network.untrust(adb, serial!).catch(() => {})])
      this.network.failed((error as Error).message)
      if (this.watching) void this.poll()
      throw error
    }
  }

  async stopNetwork(): Promise<void> {
    await this.network.stop()
    if (!this.watching) this.leave()
  }

  // ---- Tela ----

  private async png(): Promise<Buffer | null> {
    const { adb, at } = this.need()
    const output = await adb.bytes([...at, 'exec-out', 'screencap', '-p'], 15_000)
    // Alguns aparelhos escrevem um aviso antes da imagem.
    const start = output.indexOf(PNG)
    return start < 0 ? null : output.subarray(start)
  }

  private async frame(): Promise<AndroidFrame> {
    const png = await this.png()
    return png ? this.options.toFrame(png) : { dataUrl: null, width: 0, height: 0 }
  }

  private mirrored = 0
  private async mirror(epoch: number): Promise<void> {
    const turn = ++this.mirrored
    while (this.watching && this.connected && epoch === this.epoch && turn === this.mirrored) {
      await this.frame().then(this.options.onFrame, () => {})
      await sleep(150)
    }
  }

  private guarded = 0
  /** Um aplicativo está sendo aberto, e o estado ainda mostra o anterior. */
  private opening = false
  /** Percebe quando o aplicativo em uso fecha por um erro. Durante um teste, um agente ou uma gravação, quem responde são eles. */
  private async guard(epoch: number): Promise<void> {
    const turn = ++this.guarded
    const going = () => this.watching && this.connected && epoch === this.epoch && turn === this.guarded
    while (going()) {
      const name = this.state.app?.package
      const free = () => going() && this.state.busy === null && !this.opening && this.state.app?.package === name
      if (name && free()) await this.crashes.tick(name, free).catch(() => {})
      await this.tags.tick().catch(() => {})
      await sleep(1500)
    }
  }

  private async read(): Promise<AppScreen> {
    return readScreen(await this.need().helper.source())
  }

  /** Imagem e elementos do mesmo momento. */
  async inspect(): Promise<{ frame: AndroidFrame; screen: AppScreen }> {
    this.reporter.hold(null)
    const taken = await this.shoot()
    this.reporter.hold(taken)
    return { frame: taken.png ? this.options.toFrame(taken.png) : { dataUrl: null, width: 0, height: 0 }, screen: taken.after.screen }
  }

  async checkAccessibility(): Promise<AppCheck> {
    const name = this.state.app?.package
    if (!name) throw new Error('Escolha o aplicativo primeiro.')
    const { frame, screen } = await this.inspect()
    if (!screen.elements.some((element) => element.package === name)) throw new Error(`Abra o aplicativo ${name} no celular, na tela que você quer verificar.`)
    // A pessoa ou o aparelho podem ter mudado a densidade, e a mudada é a que vale: ela vem por último.
    const density = Number([...(await this.shell('wm density')).matchAll(/density: (\d+)/g)].at(-1)?.[1]) || 160
    const { png } = this.reporter.still
    const pixels = png && frame.dataUrl ? this.options.toPixels(png) : null
    const seen = pixels?.width === screen.width ? pixels : null
    return { frame, screen, issues: checkApp(screen, name, density, seen), contrast: seen !== null }
  }

  /** O relato de um fechamento, com a última tela confirmada antes dele. */
  async reportCrash({ package: name, at, text, last }: Closed): Promise<Omit<Draft, 'id'>> {
    const { version } = await this.describe(name)
    const frame = last && this.options.toFrame(last.png)
    const app = { package: name, version, activity: last?.activity ?? '', device: this.deviceName, element: null, steps: [], crash: text, notice: !frame ? NO_IMAGE.fechou : frame.dataUrl ? null : NO_IMAGE.protegida }
    return this.reporter.draft({ app, viewport: { width: frame?.width ?? 0, height: frame?.height ?? 0 }, at, png: frame?.dataUrl ? last!.png : null, screen: null }, null, 'O aplicativo fechou por um erro')
  }

  async shoot(): Promise<Taken> {
    const look = async () => ({ screen: await this.read(), front: await this.fronts(), windows: await this.shell(WINDOWS) })
    for (let attempt = 0; ; attempt++) {
      const before = await look()
      const png = await this.png()
      const at = new Date().toISOString()
      const after = await look()
      if (attempt === 2 || shape(before.screen) === shape(after.screen)) return { png, before, after, at }
    }
  }

  /** Na ordem em que a pessoa fez, mesmo que o celular demore. */
  input(input: AndroidInput): Promise<void> {
    if (handsOff(this.state)) return Promise.reject(new Error(`${this.state.busy === 'teste' ? 'Um teste' : 'Um agente'} está usando o celular. Espere terminar.`))
    const act = () => this.act(input)
    const next = this.actions.then(() => (this.intercept ? this.intercept(input, act) : act()))
    this.actions = next.catch(() => {})
    return next
  }

  private async act(input: AndroidInput): Promise<void> {
    const { helper } = this.need()
    const whole = (value: number) => {
      const rounded = Math.round(value)
      if (!Number.isSafeInteger(rounded) || rounded < 0 || rounded > 20_000) throw new Error('Posição inválida.')
      return rounded
    }
    switch (input.type) {
      case 'tocar':
        await helper.tap(whole(input.x), whole(input.y))
        return
      case 'segurar':
        await helper.hold(whole(input.x), whole(input.y))
        return
      case 'arrastar':
        await this.shell(['input swipe', input.from.x, input.from.y, input.to.x, input.to.y, Math.min(5000, input.ms)].map((part) => (typeof part === 'number' ? whole(part) : part)).join(' '))
        return
      case 'tecla':
        if (!Object.hasOwn(ANDROID_KEYS, input.key)) throw new Error('Tecla não suportada.')
        await this.shell(`input keyevent ${ANDROID_KEYS[input.key]}`)
        return
      case 'texto': {
        const text = String(input.text).slice(0, 1000)
        if (/^[\x20-\x7e]+$/.test(text)) {
          // O comando troca %s por espaço: um %s digitado pela pessoa vai em dois pedaços.
          for (const part of text.split(/(?<=%)(?=s)/)) await this.shell(`input text ${shellQuote(part.replace(/ /g, '%s'))}`)
          return
        }
        const focused = focusedField(await helper.source())
        if (!focused) throw new Error('Toque em um campo antes de digitar.')
        if (focused.password) throw new Error('Este campo de senha não aceita acentos por aqui. Digite no celular.')
        await helper.setText(focused.text + text)
      }
    }
  }

  // ---- Aplicativo ----

  async apps(): Promise<string[]> {
    const own = /^io\.appium\./
    return [...(await this.shell('pm list packages -3')).matchAll(/^package:(\S+)/gm)].map(([, name]) => name!).filter((name) => !own.test(name)).sort()
  }

  private async describe(name: string): Promise<AndroidApp> {
    return { package: name, version: /versionName=(\S+)/.exec(await this.shell(`dumpsys package ${name}`))?.[1] ?? '' }
  }

  async open(name: string): Promise<AndroidApp> {
    if (this.state.map?.running && this.state.map.package !== name) throw new Error('Termine o mapa antes de trocar de aplicativo.')
    if (!this.state.map?.running) this.free()
    const entry = await this.entry(name)
    // A escolha de endereços é de cada aplicativo.
    if (this.state.network.step === 'ligada' && this.state.network.app !== name) await this.network.stop()
    if (this.tags.state.app !== name) await this.tags.stop()
    this.reporter.hold(null)
    this.opening = true
    try {
      await this.crashes.begin(name)
      await this.begin(entry)
      const app = await this.describe(name)
      this.update({ app })
      return app
    } finally {
      this.opening = false
    }
  }

  /** Reabre o aplicativo, que só então passa a anotar os eventos que envia. */
  async startTags(): Promise<void> {
    const name = this.state.app?.package
    if (!name) throw new Error('Escolha o aplicativo primeiro.')
    this.free()
    await this.shell(`am force-stop ${name}`)
    const since = await this.tags.prepare()
    await this.open(name)
    this.tags.start(name, since)
  }

  private async entry(name: string): Promise<string> {
    if (!isPackage(name)) throw new Error('Aplicativo inválido.')
    const entry = (await this.shell(`cmd package resolve-activity --brief -c ${LAUNCHER} ${name}`)).trim().split(/\r?\n/).at(-1)!
    if (/^[\w.]+\/[\w.$]+$/.test(entry)) return entry
    const installed = (await this.shell(`pm path ${name} || true`)).includes('package:')
    throw new Error(installed ? 'Este aplicativo não tem uma tela inicial para abrir.' : `O aplicativo ${name} não está instalado neste celular.`)
  }

  private async begin(entry: string): Promise<void> {
    const output = await this.shell(`am start -n ${shellQuote(entry)}`)
    if (/^Error/m.test(output)) throw new Error('O celular não abriu o aplicativo.')
  }

  private async wipe(name: string): Promise<void> {
    if (!/Success/.test(await this.shell(`pm clear ${name}`))) throw new Error('O celular não limpou os dados do aplicativo.')
  }

  async install(path: string | null, replace: boolean): Promise<InstallResult> {
    const { adb, at } = this.need()
    this.free()
    const file = path ?? this.lastApk
    if (!file) throw new Error('Escolha o APK de novo.')
    const name = apkPackage(file)
    this.lastApk = file
    if (replace) await adb.run([...at, 'uninstall', name], 60_000)
    try {
      // -t aceita o APK que o Android Studio gera para testes.
      const output = await adb.run([...at, 'install', '-r', '-t', file], 600_000)
      if (/Failure \[/.test(output)) throw new Error(output)
    } catch (error) {
      const { message } = error as Error
      if (/VERSION_DOWNGRADE/.test(message)) {
        const { version } = await this.describe(name)
        return { conflict: `O celular tem uma versão mais nova${version && ` (${version})`}. Desinstale-a para usar a deste arquivo. Os dados dela serão perdidos.` }
      }
      if (/UPDATE_INCOMPATIBLE|INCONSISTENT_CERTIFICATES/.test(message)) {
        return { conflict: 'O aplicativo instalado tem outra assinatura. Desinstale-o para continuar. Os dados dele serão perdidos.' }
      }
      throw new Error(installProblem(message))
    }
    return { app: await this.open(name) }
  }

  async clear(): Promise<void> {
    const { app } = this.state
    if (!app) throw new Error('Escolha um aplicativo.')
    this.free()
    await this.wipe(app.package)
    await this.open(app.package)
  }

  /** Devolve o celular como estava, sem o auxiliar. */
  async removeHelper(): Promise<void> {
    this.free()
    const { helper } = this.need()
    this.release()
    this.update({ problem: 'O auxiliar foi removido do celular. Conecte de novo para instalá-lo.' })
    await this.stopping
    await helper.uninstall()
  }

  // ---- Mapa ----

  private async activity(): Promise<{ package: string; name: string }> {
    const { package: name, activity } = readFront(await this.fronts(), '')
    return { package: name, name: activity }
  }

  private fronts(): Promise<string> {
    return this.shell("dumpsys activity activities | grep -E 'ResumedActivity|Hist'")
  }

  async startMap(): Promise<void> {
    if (this.state.map?.running) return
    this.free()
    const front = (await this.read()).package
    // Sem um aplicativo escolhido, vale o que a pessoa abriu no celular.
    const app = this.state.app ?? (isPackage(front) && !/launcher|systemui/i.test(front) ? await this.describe(front) : null)
    if (!app) throw new Error('Abra o aplicativo que você quer mapear.')
    this.mapper = new ScreenMapper(this.options.masked())
    this.images.clear()
    this.written.clear()
    const device = this.state.devices.find(({ serial }) => serial === this.state.serial)
    this.update({
      app,
      mapFolder: null,
      map: { package: app.package, version: app.version, device: `${device?.model ?? 'Android'}, Android ${this.state.android}`, startedAt: new Date().toISOString(), running: true, outside: false, screens: [] },
    })
    void this.follow(this.epoch)
  }

  stopMap(): void {
    if (this.state.map) this.update({ map: { ...this.state.map, running: false, outside: false } })
  }

  private publish(patch: { outside?: boolean } = {}): void {
    const { map } = this.state
    if (map && this.mapper) this.update({ map: { ...map, ...patch, screens: structuredClone(this.mapper.screens) } })
  }

  private following = 0
  /** Acompanha a navegação, feita aqui ou com o dedo no celular, e guarda cada tela quando ela fica parada. */
  private async follow(epoch: number): Promise<void> {
    const turn = ++this.following
    let known = ''
    let attempts = 0
    const going = () => this.state.map?.running && this.connected && epoch === this.epoch && turn === this.following
    while (going()) {
      try {
        const view = await this.read()
        const outside = view.package !== this.state.map!.package
        if (outside !== this.state.map?.outside && going()) this.publish({ outside })
        const now = JSON.stringify(view.elements)
        if (outside || now === known) {
          await sleep(400)
          continue
        }
        const done = await this.capture(view, false, ++attempts >= 4, going)
        if (done) {
          known = now
          attempts = 0
        }
      } catch {
        // Uma leitura pode falhar no meio de uma transição. A próxima volta resolve.
        await sleep(600)
      }
    }
  }

  /** Só guarda se a tela não mudou enquanto era lida e fotografada. */
  private async capture(view: AppScreen, force: boolean, anyway: boolean, going: () => unknown): Promise<boolean> {
    const activity = await this.activity()
    const png = await this.png()
    if (!anyway && shape(await this.read()) !== shape(view)) return false
    if (!going() || !this.mapper) return false
    const { screen, isNew, changed } = this.mapper.add(view, activity.package === view.package ? activity.name : '', force)
    if (isNew && png) this.images.set(screen.id, png)
    if (changed) {
      this.publish()
      this.write()
    }
    return true
  }

  /** Guarda a tela de agora como nova, quando o reconhecimento automático a juntou com outra. */
  async mapNow(): Promise<void> {
    const { map } = this.state
    if (!map?.running) throw new Error('Comece um mapa primeiro.')
    for (let attempt = 1; ; attempt++) {
      const view = await this.read()
      if (view.package !== map.package) throw new Error('A tela aberta é de outro aplicativo.')
      if (await this.capture(view, true, attempt >= 3, () => this.state.map?.running)) return
      if (attempt >= 3) return
    }
  }

  screenImage(id: number): string | null {
    const png = this.images.get(id)
    return png ? this.options.toFrame(png).dataUrl : null
  }

  renameScreen(id: number, name: string): void {
    this.mapper?.rename(id, name)
    this.publish()
    this.write()
  }

  removeScreen(id: number): void {
    this.mapper?.remove(id)
    this.images.delete(id)
    this.publish()
    this.write()
  }

  /** Daqui em diante, cada tela nova entra na pasta sozinha. */
  saveMap(parent: string): string {
    const { map } = this.state
    if (!map) throw new Error('Não há um mapa para salvar.')
    const at = new Date()
    const two = (value: number) => String(value).padStart(2, '0')
    const stamp = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}`
    const folder = join(parent, `mapa-${map.package}-${stamp}`)
    mkdirSync(join(folder, 'telas'), { recursive: true })
    this.written.clear()
    this.update({ mapFolder: folder })
    this.write(true)
    return folder
  }

  private write(strict = false): void {
    const { map, mapFolder } = this.state
    if (!map || !mapFolder) return
    try {
      const images = new Map(map.screens.flatMap((screen) => (this.images.has(screen.id) ? [[screenFile(screen), this.images.get(screen.id)!] as const] : [])))
      // Uma tela removida ou renomeada não deixa a imagem antiga para trás.
      for (const name of this.written) if (!images.has(name)) rmSync(join(mapFolder, 'telas', name), { force: true })
      for (const [name, png] of images) if (!this.written.has(name)) writeFileSync(join(mapFolder, 'telas', name), png)
      this.written = new Set(images.keys())
      for (const [name, text] of Object.entries(mapFiles(map))) writeFileSync(join(mapFolder, name), text)
    } catch (error) {
      this.update({ mapFolder: null })
      const text = `O mapa não foi salvo em ${basename(mapFolder)}. Escolha a pasta de novo. ${(error as Error).message}`
      if (strict) throw new Error(text)
      this.options.onNotice(text)
    }
  }

  async stop(): Promise<void> {
    this.emulator.leave()
    clearTimeout(this.leaving)
    this.watching = false
    this.stopMap()
    this.network.silence()
    this.release()
    await this.stopping
    await this.networkStart
    this.adb?.stop()
  }
}

/** Mesma tela no mesmo lugar, mesmo que um relógio ou contador tenha mudado. */
const shape = ({ elements }: AppScreen) => elements.map(({ className, resourceId, box }) => `${className} ${resourceId} ${box.x} ${box.y} ${box.width} ${box.height}`).join('\n')
