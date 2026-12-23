import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'

/** PNG com faixas, para não parecer uma tela protegida. Com `black`, é toda preta. */
export function stripes(width: number, height: number, tone: number, black = false): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(crc32(body), body.length + 4)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 0], 8)
  const rows = Buffer.concat(Array.from({ length: height }, (_, y) => Buffer.concat([Buffer.from([0]), Buffer.alloc(width, black ? 0 : y % 80 < 40 ? tone : 230)])))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

interface View {
  tag: string
  at?: Record<string, string>
  box: [number, number, number, number]
}

export const WIDTH = 360
export const HEIGHT = 720

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export function tree(views: View[], name = 'exemplo.loja'): string {
  const node = ({ tag, at = {}, box: [x, y, width, height] }: View) => {
    const all = { package: name, class: tag, text: '', clickable: 'false', password: 'false', focused: 'false', bounds: `[${x},${y}][${x + width},${y + height}]`, ...at }
    return `<${tag} ${Object.entries(all).map(([key, value]) => (value.includes('"') ? `${key}='${escape(value).replace(/'/g, '&apos;')}'` : `${key}="${escape(value)}"`)).join(' ')} />`
  }
  return `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>\r\n<hierarchy index="0" class="hierarchy" rotation="0" width="${WIDTH}" height="${HEIGHT}">\n<android.widget.FrameLayout package="${name}" class="android.widget.FrameLayout" text="" bounds="[0,0][${WIDTH},${HEIGHT}]">${views.map(node).join('\n')}</android.widget.FrameLayout></hierarchy>`
}

/** Celular de mentira: um adb que pergunta a este servidor, e o servidor de automação que rodaria no aparelho. */
export class FakeAndroid {
  readonly dir = mkdtempSync(join(tmpdir(), 'sentinel-adb-'))
  readonly adb = join(this.dir, 'adb')
  readonly commands: string[] = []
  readonly calls: { path: string; body: any }[] = []
  devices = ''
  /** O aplicativo em primeiro plano, a tela dele e o texto digitado. */
  front = 'launcher.exemplo'
  screen: 'inicio' | 'carrinho' = 'inicio'
  typed = ''
  scrolled = 0
  black = false
  /** Mostra também a senha, o resultado e um desenho sem nome no carrinho. */
  full = false
  focus: 'cupom' | 'senha' = 'cupom'
  password = ''
  applied = ''
  keyboard = false
  /** Dá um erro ao abrir o carrinho. */
  broken = false
  cleared = 0
  /** O aplicativo envia um evento pelo Firebase. */
  tag(name: string, bundle: string, pid = 4321): void {
    this.tags.push(`${(Date.now() / 1000).toFixed(3)}  ${pid}  4350 V FA      : Logging event (FE): ${name}, Bundle[{${bundle}}]`)
  }
  version = '3.4.1'
  /** Registro de fechamentos, em linhas do logcat. */
  crashes: string[] = []
  /** Eventos que o Firebase anotou, em linhas do logcat, e se o aplicativo foi aberto com o registro ligado. */
  tags: string[] = []
  verbose = false
  /** Mostra o aviso do Android de que o aplicativo fechou. */
  notice = false
  /** Outro aplicativo à vista ao lado ou sobre o que está na frente. */
  beside = ''
  /** Processo citado no aviso de erro. */
  failed = 'exemplo.loja'
  /** Escreve a senha digitada na tela e no registro de fechamentos. */
  leaky = false
  /** Notificações abertas por cima do aplicativo. */
  shade = false
  installReply: string[] = []
  /** Rede do celular: o proxy configurado, a porta deste computador que ele alcança e o certificado que recebeu. */
  proxy = ''
  reversed = 0
  authority = ''
  trusted = false
  private server!: Server
  private runners = new Set<ServerResponse>()

  private windows(focus: string): string[] {
    const window = (index: number, title: string, owner: string, type: string) => [`  Window #${index} Window{a${index} u0 ${title}}:`, `    mOwnerUid=10${index} package=${owner} appop=NONE`, `    mAttrs={(0,0)(fillxfill) ty=${type} fmt=TRANSLUCENT}`, '    isVisible=true']
    return [
      // Sobra de um travamento de outra hora, com outro aplicativo.
      'WINDOW MANAGER LAST ANR (dumpsys window lastanr)',
      ...window(0, 'exemplo.banco/.Saldo', 'exemplo.banco', 'BASE_APPLICATION'),
      '  mCurrentFocus=Window{f0 u0 exemplo.banco/exemplo.banco.Saldo}',
      'WINDOW MANAGER POLICY STATE (dumpsys window policy)',
      `  mCurrentFocus=Window{a1b2 u0 ${focus}}`,
      'WINDOW MANAGER WINDOWS (dumpsys window windows)',
      ...window(4, 'StatusBar', 'com.android.systemui', 'STATUS_BAR'),
      ...(this.notice ? window(3, focus, 'android', 'SYSTEM_ALERT') : []),
      ...(this.beside ? window(2, `${this.beside}/.Janela`, this.beside, 'BASE_APPLICATION') : []),
      ...window(1, `${this.front}/.${this.activity}`, this.front, 'BASE_APPLICATION'),
      'HOME=launcher.exemplo/.Inicio',
    ]
  }

  private get activity(): string {
    return this.screen === 'inicio' ? 'InicioActivity' : 'CarrinhoActivity'
  }

  get running(): boolean {
    return this.runners.size > 0
  }

  async start(): Promise<void> {
    this.server = createServer((request, response) => {
      let body = ''
      request.on('data', (part) => (body += part))
      request.on('end', () => (request.url === '/emulador' ? this.boot(JSON.parse(body), response) : request.url === '/adb' ? this.command(JSON.parse(body), response) : this.automation(request.url!, body, response)))
    })
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve))
    writeFileSync(
      this.adb,
      `#!/usr/bin/env node
const request = require('node:http').request({ host: '127.0.0.1', port: ${this.port}, path: '/adb', method: 'POST' }, (response) => {
  response.on('error', () => {})
  response.pipe(process.stdout)
  response.on('end', () => (process.exitCode = Number(response.headers['x-exit'])))
})
request.end(JSON.stringify(process.argv.slice(2)))`,
    )
    chmodSync(this.adb, 0o755)
  }

  stop(): void {
    this.server.closeAllConnections()
    this.server.close()
  }

  private get port(): number {
    return (this.server.address() as AddressInfo).port
  }

  plug(state = 'device'): void {
    this.devices = `NX2-4471               ${state} product:nimbo model:Nimbo_X2 device:nimbo transport_id:1`
  }

  unplug(): void {
    this.devices = ''
    this.stopRunners()
  }

  /** Pasta de um emulador de mentira, que aparece ligado quando `booted` vira true. */
  booted = false
  private emulator: ServerResponse | null = null
  get emulatorOn(): boolean {
    return !!this.emulator
  }
  /** O programa do emulador, para pôr no lugar do verdadeiro. A aceleração falta enquanto existir o arquivo `sem-aceleracao`. */
  get emulatorProgram(): string {
    return `#!/usr/bin/env node
if (process.argv.includes('-accel-check')) process.exit(require('node:fs').existsSync(${JSON.stringify(join(this.dir, 'sem-aceleracao'))}) ? 3 : 0)
const request = require('node:http').request({ host: '127.0.0.1', port: ${this.port}, path: '/emulador', method: 'POST' }, (response) => {
  response.on('error', () => {})
  response.resume().on('end', () => process.exit(0))
})
request.end(JSON.stringify({ args: process.argv.slice(2), home: process.env.ANDROID_AVD_HOME }))`
  }
  started: { args: string[]; home: string } | null = null

  private stopRunners(): void {
    for (const response of this.runners) response.end()
    this.runners.clear()
  }

  /** O aplicativo fecha por um erro, e o Android mostra o aviso. */
  crash(message: string, name = 'exemplo.loja'): void {
    const at = (Date.now() / 1000).toFixed(3)
    const pid = name === 'exemplo.loja' ? 4321 : 5432
    this.crashes.push(...['FATAL EXCEPTION: main', `Process: ${name}, PID: ${pid}`, `java.lang.IllegalStateException: ${message}`, '\tat exemplo.loja.Carrinho.abrir(Carrinho.java:42)'].map((text) => `  ${at}  ${pid}  ${pid} E AndroidRuntime: ${text}`))
    if (name === 'exemplo.loja') Object.assign(this, { front: 'launcher.exemplo', notice: true })
  }

  density = 'Physical density: 160\n'

  xml(): string {
    if (this.notice) return tree([{ tag: 'android.widget.TextView', at: { text: 'Loja parou' }, box: [20, 300, 200, 40] }, { tag: 'android.widget.Button', at: { 'resource-id': 'android:id/aerr_close', text: 'Fechar app', clickable: 'true' }, box: [20, 350, 200, 40] }], 'android')
    if (this.shade) return tree([{ tag: 'android.widget.TextView', at: { text: 'Mensagem particular' }, box: [0, 40, 200, 40] }], 'com.android.systemui')
    if (this.front !== 'exemplo.loja') return tree([{ tag: 'android.widget.TextView', at: { text: 'Atalhos' }, box: [0, 40, 200, 40] }], this.front)
    if (this.screen === 'carrinho')
      return tree([
        { tag: 'android.widget.TextView', at: { text: 'Carrinho' }, box: [20, 40, 200, 40] },
        { tag: 'android.widget.EditText', at: { 'resource-id': 'exemplo.loja:id/cupom', text: this.typed || 'Cupom', hint: 'Cupom', 'showing-hint': String(!this.typed), clickable: 'true', focused: String(this.focus === 'cupom') }, box: [20, 120, 320, 50] },
        { tag: 'android.widget.Button', at: { 'content-desc': 'Aplicar cupom', clickable: 'true' }, box: [20, 200, 120, 50] },
        ...(this.full
          ? [
              { tag: 'android.widget.EditText', at: { 'resource-id': 'exemplo.loja:id/senha', text: '•'.repeat(this.password.length), hint: 'Senha', password: 'true', clickable: 'true', focused: String(this.focus === 'senha') }, box: [20, 270, 320, 50] as View['box'] },
              { tag: 'android.widget.TextView', at: { 'resource-id': 'exemplo.loja:id/resultado', text: this.applied }, box: [20, 340, 320, 40] as View['box'] },
              { tag: 'android.widget.ImageView', at: { clickable: 'true' }, box: [20, 400, 320, 120] as View['box'] },
            ]
          : []),
      ])
    return tree([
      { tag: 'android.widget.TextView', at: { text: 'Produtos' }, box: [20, 40, 200, 40] },
      { tag: 'android.widget.Button', at: { 'resource-id': 'exemplo.loja:id/carrinho', text: 'Ver carrinho', clickable: 'true' }, box: [20, 100, 200, 50] },
      ...(this.full ? [{ tag: 'android.widget.ListView', at: { scrollable: 'true' }, box: [0, 180, WIDTH, 500] as View['box'] }] : []),
      ...Array.from({ length: 5 }, (_, index) => ({ tag: 'android.widget.TextView', at: { text: `Item ${index + 1 + this.scrolled}` }, box: [20, 200 + index * 90, 320, 60] as View['box'] })),
    ])
  }

  private write(change: (text: string) => string): void {
    if (this.focus === 'senha') this.password = change(this.password)
    else this.typed = change(this.typed)
  }

  private touch(y: number): void {
    const inside = (top: number) => y >= top && y < top + 50
    if (this.front !== 'exemplo.loja') return
    if (this.screen === 'inicio') {
      if (!inside(100)) return
      if (this.broken) this.front = 'launcher.exemplo'
      else this.screen = 'carrinho'
      return
    }
    if (inside(120) || (this.full && inside(270))) Object.assign(this, { focus: inside(120) ? 'cupom' : 'senha', keyboard: true })
    if (inside(200)) this.applied = `Cupom ${this.typed} aplicado`
  }

  private boot(started: { args: string[]; home: string }, response: ServerResponse): void {
    this.started = started
    response.writeHead(200).write('\n')
    this.emulator = response
    this.devices = 'emulator-5580          device product:sdk model:sdk_gphone64_x86_64 device:emu64x transport_id:2'
  }

  private command(args: string[], response: ServerResponse): void {
    const line = args.join(' ')
    this.commands.push(line)
    const reply = (text: string | Buffer, exit = 0) => response.writeHead(200, { 'x-exit': String(exit) }).end(text)
    const shell = / shell /.test(line) ? line.slice(line.indexOf(' shell ') + 7) : null
    if (line === 'devices -l') return void reply(`List of devices attached\n${this.devices}\n\n`)
    if (!this.devices && args[0] === '-s') return void reply('error: device not found', 1)
    if (line === '-s emulator-5580 emu kill') {
      this.unplug()
      this.emulator?.end()
      this.emulator = null
      return void reply('OK: killing emulator, bye bye\n')
    }
    if (args[2] === 'root') {
      this.stopRunners()
      return void reply('restarting adbd as root\n')
    }
    if (args[2] === 'push') this.authority = readFileSync(args[3]!, 'utf8')
    if (shell?.includes('mount -t tmpfs')) {
      this.trusted = true
      return void reply(`${/ls (\S+)$/.exec(shell)![1]}\n`)
    }
    if (shell?.includes('umount')) this.trusted = false
    if (line.includes(' reverse tcp:0')) {
      this.reversed = Number(args.at(-1)!.slice(4))
      return void reply('41000\n')
    }
    if (shell === 'settings get global http_proxy') return void reply(`${this.proxy || 'null'}\n`)
    if (shell?.startsWith('settings put global http_proxy ')) this.proxy = shell.slice(31)
    if (shell === 'getprop sys.boot_completed') return void reply(this.booted ? '1\n' : '\n')
    if (shell?.startsWith('am instrument')) {
      response.writeHead(200, { 'x-exit': '0' }).write('\n')
      this.runners.add(response)
      response.on('close', () => this.runners.delete(response))
      return
    }
    if (shell?.startsWith('am force-stop io.appium')) this.stopRunners()
    if (shell?.startsWith('am start')) Object.assign(this, { front: 'exemplo.loja', notice: false })
    if (shell === 'am force-stop exemplo.loja' || shell === 'pm clear exemplo.loja') {
      Object.assign(this, { screen: 'inicio', typed: '', password: '', applied: '', scrolled: 0, focus: 'cupom', keyboard: false })
      if (shell.startsWith('pm')) this.cleared++
    }
    if (shell?.startsWith('setprop log.tag.FA ')) {
      this.verbose = shell.includes('VERBOSE')
      return void reply(`${Date.now() / 1000}\n`)
    }
    if (shell?.includes('-s FA:V')) return void reply(`4321\n\n${this.tags.join('\n')}\n`)
    if (shell?.startsWith('pidof')) return void reply(this.front === 'exemplo.loja' ? '4321\n' : '')
    if (shell?.startsWith('date +%s') || shell?.startsWith('dumpsys window')) {
      const focus = this.notice ? `Application Error: ${this.failed}` : this.shade ? 'NotificationShade' : `${this.front}/${this.front}.${this.activity}`
      const mark = this.crashes.filter((line) => /Process: exemplo\.loja[,:]/.test(line)).at(-1)
      return void reply([
        ...(shell.startsWith('date') ? [Math.floor(Date.now() / 1000)] : []),
        ...(shell.includes('mCurrentFocus') ? this.windows(focus) : []),
        ...(shell.includes('| tail') ? [mark ?? ''] : shell.includes('logcat') ? ['--------- beginning of crash', ...this.crashes] : []),
      ].join('\n') + '\n')
    }
    if (shell?.startsWith('dumpsys input_method')) return void reply(`    mInputShown=${this.keyboard}\n`)
    if (shell === 'input keyevent 4' && this.keyboard) {
      this.keyboard = false
      return void reply('')
    }
    if (shell === 'input keyevent 67') this.write((text) => text.slice(0, -1))
    if (shell === 'input keyevent 3') this.front = 'launcher.exemplo'
    if (shell === 'input keyevent 4') this.screen = 'inicio'
    if (shell?.startsWith('input swipe')) this.scrolled += 3
    if (shell?.startsWith('input text ')) this.write((text) => text + shell.slice(12, -1).replace(/%s/g, ' '))
    if (line.includes(' forward tcp:0')) return void reply(`${this.port}\n`)
    if (line.endsWith('exec-out screencap -p')) return void reply(stripes(WIDTH, HEIGHT, this.screen === 'inicio' ? 90 : 160, this.black))
    if (args[2] === 'install' && args.at(-1)!.includes('loja')) {
      const failure = this.installReply.shift()
      return void reply(failure ? `Failure [${failure}]` : 'Success', failure ? 1 : 0)
    }
    if (shell === 'wm density') return void reply(this.density)
    if (shell?.startsWith('getprop')) return void reply('35\n15\n')
    if (shell?.startsWith('dumpsys package io.appium')) return void reply('    versionName=11.7.23\n')
    if (shell?.startsWith('dumpsys package')) return void reply(`    versionName=${this.version}\n`)
    if (shell?.startsWith('dumpsys activity')) return void reply(`  topResumedActivity=ActivityRecord{1 u0 ${this.front}/.${this.activity} t6}\n`)
    if (shell?.startsWith('pm list')) return void reply('package:io.appium.uiautomator2.server\npackage:exemplo.loja\npackage:exemplo.agenda\n')
    if (shell?.startsWith('cmd package resolve-activity')) return void reply('priority=0\nexemplo.loja/.InicioActivity\n')
    reply('Success\n')
  }

  private automation(path: string, body: string, response: ServerResponse): void {
    const value = (value: unknown) => response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ sessionId: '1', value }))
    if (!this.running) return void response.destroy()
    if (path === '/status') return void value({ ready: true })
    if (path === '/session') return void value({ sessionId: '1' })
    const command = path.replace('/session/1', '')
    const data = body ? JSON.parse(body) : null
    if (command !== '/source') this.calls.push({ path: command, body: data })
    if (command === '/source') return void value(this.xml())
    if (command === '/element/active') return void value({ ELEMENT: 'campo' })
    if (command === '/element/campo/value') {
      this.write(() => data.text)
      if (this.leaky && this.password) {
        this.applied = `Senha ${this.password} recusada`
        const { front, notice } = this
        this.crash(`senha ${this.password} recusada`)
        Object.assign(this, { front, notice })
      }
    }
    if (command === '/appium/gestures/click') this.touch(data.offset.y)
    value(null)
  }
}
