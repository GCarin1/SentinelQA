import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { NO_NETWORK, type AppNetworkState } from '../../shared/android'
import type { NetworkDetail, NetworkEntry } from '../../shared/types'
import type { Adb } from './adb'
import { createAuthority, expired, type Pair } from './certificate'
import { AppProxy, type ProxyOptions } from './proxy'
import { trustInEmulator, untrustInEmulator } from './trust'

/** A autoridade deste computador. A chave só existe na memória e no cofre do sistema. */
export class Authority {
  private pair: Pair | null = null

  constructor(private vault: { get(): string | null; set(text: string): void }) {}

  read(): Pair {
    if (this.pair && !expired(this.pair.cert)) return this.pair
    try {
      const saved = JSON.parse(Buffer.from(this.vault.get() ?? '', 'base64').toString('utf8')) as Pair
      if (typeof saved.key === 'string' && typeof saved.cert === 'string' && !expired(saved.cert)) return (this.pair = saved)
    } catch {
      // Ainda não há uma, ou a guardada é de outro usuário ou computador.
    }
    this.pair = createAuthority()
    try {
      this.vault.set(Buffer.from(JSON.stringify(this.pair)).toString('base64'))
    } catch {
      // Sem um cofre, vale só até o SentinelQA fechar. Nunca vai para um arquivo aberto.
    }
    return this.pair
  }
}

export interface NetworkOptions extends Pick<ProxyOptions, 'route' | 'trusted'> {
  authority: Authority
  /** Guarda como era a rede de cada celular antes da troca, para devolver mesmo depois de uma queda. */
  record: string
  hosts: (app: string) => string[]
  onState: (state: AppNetworkState) => void
  onCalls: (calls: NetworkEntry[]) => void
}

const SETTING = 'settings get global http_proxy'
/** Um proxy vazio: o Android só esquece o anterior quando recebe este valor. */
const NONE = ':0'
const isProxy = (value: string) => /^[\w.[\]:-]*:\d+$/.test(value)

/** Chamadas de API do aplicativo escolhido: liga o proxy, muda a rede do celular e a devolve ao terminar. */
export class AppNetwork {
  state: AppNetworkState = NO_NETWORK
  private proxy: AppProxy | null = null
  private at: { adb: Adb; serial: string; port: number; own: boolean } | null = null
  private seen = new Map<string, number>()
  private telling: NodeJS.Timeout | undefined
  private quiet = false
  /** Terminar cancela um começo em andamento, e espera ele desfazer o que já fez. */
  private turn = 0
  private starting: Promise<unknown> = Promise.resolve()

  constructor(private options: NetworkOptions) {}

  private update(patch: Partial<AppNetworkState>): void {
    this.state = { ...this.state, ...patch }
    this.options.onState(this.state)
  }

  /** Uma tela faz dezenas de chamadas de uma vez: junta os avisos. */
  private tell(): void {
    if (this.quiet) return
    this.telling ??= setTimeout(() => {
      this.telling = undefined
      this.options.onCalls(this.list())
      this.update({ hosts: this.hosts() })
    }, 120)
  }

  /** O SentinelQA está fechando: ninguém mais lê os avisos, nem há preferências para consultar. */
  silence(): void {
    this.quiet = true
    clearTimeout(this.telling)
  }

  private hosts(): AppNetworkState['hosts'] {
    const chosen = new Set(this.options.hosts(this.state.app))
    return [...new Set([...chosen, ...this.seen.keys()])].map((host) => ({ host, calls: this.seen.get(host) ?? 0, chosen: chosen.has(host) }))
  }

  list(): NetworkEntry[] {
    return this.proxy?.list() ?? []
  }

  detail(id: number): NetworkDetail | null {
    return this.proxy?.detail(id) ?? null
  }

  clear(): void {
    this.proxy?.clear()
  }

  /** A escolha mudou: as conexões abertas com o endereço recomeçam, para valer já. */
  choose(host: string): void {
    this.proxy?.drop(host)
    this.tell()
  }

  preparing(app: string): void {
    this.update({ ...NO_NETWORK, step: 'ligando', app })
  }

  failed(problem: string): void {
    this.update({ step: 'desligada', problem })
  }

  async trust(adb: Adb, serial: string): Promise<void> {
    // Anotado antes: uma queda no meio ainda tira o certificado na próxima conexão.
    await this.note(adb, serial)
    await trustInEmulator(adb, serial, this.options.authority.read().cert)
  }

  untrust(adb: Adb, serial: string): Promise<void> {
    return untrustInEmulator(adb, serial)
  }

  private async note(adb: Adb, serial: string): Promise<void> {
    const before = (await adb.run(['-s', serial, 'shell', SETTING])).trim()
    this.write({ ...this.read(), [serial]: isProxy(before) ? before : NONE })
  }

  /** `own` é o emulador do SentinelQA, que já recebeu o certificado. */
  start(adb: Adb, serial: string, app: string, own: boolean): Promise<void> {
    const work = this.begin(adb, serial, app, own)
    this.starting = work.catch(() => {})
    return work
  }

  private async begin(adb: Adb, serial: string, app: string, own: boolean): Promise<void> {
    const turn = ++this.turn
    const going = () => {
      if (turn !== this.turn) throw new Error('A captura foi interrompida antes de começar.')
    }
    // As chamadas da captura anterior ficam até outra começar.
    this.proxy?.close()
    this.seen.clear()
    const emulator = serial.startsWith('emulator-')
    const proxy = new AppProxy({
      authority: () => this.options.authority.read(),
      chosen: (host) => this.options.hosts(app).includes(host),
      route: this.options.route,
      trusted: this.options.trusted,
      // O endereço que o emulador usa para falar com este computador.
      alias: (host) => (emulator && host === '10.0.2.2' ? '127.0.0.1' : host),
      onHost: (host) => {
        // Um aplicativo que inventa endereços não pode encher a memória.
        if (this.seen.has(host) || this.seen.size < 500) this.seen.set(host, (this.seen.get(host) ?? 0) + 1)
        this.tell()
      },
      onChange: () => this.tell(),
    })
    this.proxy = proxy
    try {
      const local = await proxy.open()
      going()
      const port = Number((await adb.run(['-s', serial, 'reverse', 'tcp:0', `tcp:${local}`])).trim())
      if (!port) throw new Error('O celular não aceitou a ligação com este computador.')
      this.at = { adb, serial, port, own }
      going()
      const shell = (command: string) => adb.run(['-s', serial, 'shell', command])
      // Anotado antes da troca: uma queda no meio ainda tem como voltar.
      await this.note(adb, serial)
      going()
      const value = `127.0.0.1:${port}`
      await shell(`settings put global http_proxy ${value}`)
      if ((await shell(SETTING)).trim() !== value) throw new Error('O celular não deixou mudar a rede. Um aparelho gerenciado pela empresa pode proibir a troca.')
      going()
    } catch (error) {
      await this.undo()
      throw error
    }
    this.update({ ...NO_NETWORK, step: 'ligada', app, own, since: new Date().toISOString(), hosts: this.hosts() })
    this.options.onCalls([])
  }

  /** Devolve a rede ao que era. Com o celular fora do alcance, `restore` termina na próxima conexão. */
  async stop(): Promise<void> {
    this.turn++
    this.proxy?.close()
    await this.starting
    await this.undo()
  }

  private async undo(): Promise<void> {
    const { at } = this
    this.at = null
    this.proxy?.close()
    if (!at) return
    const { adb, serial, port, own } = at
    const back = await this.restore(adb, serial).then(() => true, () => false)
    await Promise.all([
      adb.run(['-s', serial, 'reverse', '--remove', `tcp:${port}`], 5000).catch(() => {}),
      own && untrustInEmulator(adb, serial).catch(() => {}),
    ])
    this.update({ step: 'desligada', ...(!back && { problem: 'O celular saiu com a captura ligada e fica sem internet até ser ligado aqui de novo.' }) })
  }

  /** Há algo de uma captura anterior a desfazer neste celular. */
  pending(serial: string): boolean {
    return serial in this.read()
  }

  async restore(adb: Adb, serial: string): Promise<void> {
    const { [serial]: before, ...others } = this.read()
    if (before === undefined) return
    await adb.run(['-s', serial, 'shell', `settings put global http_proxy ${isProxy(before) ? before : NONE}`], 5000)
    this.write(others)
    if (this.state.problem && this.state.step === 'desligada') this.update({ problem: null })
  }

  private read(): Record<string, string> {
    try {
      const saved: unknown = JSON.parse(readFileSync(this.options.record, 'utf8'))
      return Object.fromEntries(Object.entries(saved as object).filter(([, value]) => typeof value === 'string'))
    } catch {
      return {}
    }
  }

  private write(record: Record<string, string>): void {
    if (!Object.keys(record).length && !existsSync(this.options.record)) return
    mkdirSync(dirname(this.options.record), { recursive: true })
    writeFileSync(this.options.record, JSON.stringify(record))
  }

  /** O que o desenvolvedor inclui na versão de teste para um celular aceitar a leitura. */
  exportConfig(parent: string): string {
    const folder = join(parent, 'sentinelqa-rede-android')
    for (const [name, text] of Object.entries(configFiles(this.options.authority.read().cert))) {
      const file = join(folder, name)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, text)
    }
    return folder
  }
}

const XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <!-- Só vale em versões de depuração (android:debuggable="true"). A versão da loja ignora este bloco. -->
    <debug-overrides>
        <trust-anchors>
            <certificates src="system" />
            <certificates src="@raw/sentinelqa" />
        </trust-anchors>
    </debug-overrides>
</network-security-config>
`

const GUIDE = `# Ler as chamadas de API em um celular

O Android só deixa o SentinelQA ler o HTTPS de um aplicativo que aceite o certificado dele. Estes arquivos fazem isso na versão de teste.

1. Copie a pasta \`res\` para \`app/src/debug/\` do projeto Android.
2. No \`AndroidManifest.xml\` da versão de teste, inclua na marca \`<application>\`:

   \`\`\`xml
   android:networkSecurityConfig="@xml/sentinelqa_rede"
   \`\`\`

   Se o aplicativo já tem um arquivo desses, copie só o bloco \`<debug-overrides>\` para ele.
3. Gere o APK de depuração e instale pelo SentinelQA.

O certificado é público e vale um ano. Ele foi criado neste computador, e só o SentinelQA daqui consegue usá-lo. Em outro computador, exporte de novo.

A versão da loja não é afetada: o Android ignora \`<debug-overrides>\` fora da depuração. Um aplicativo com certificado fixo (pinning) continua recusando a leitura.
`

export const configFiles = (cert: string): Record<string, string> => ({
  'res/xml/sentinelqa_rede.xml': XML,
  'res/raw/sentinelqa.pem': cert,
  'LEIA-ME.md': GUIDE,
})
