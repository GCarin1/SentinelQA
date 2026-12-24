import { readAppTags, type AppTagsState, type TagEvent } from '../../shared/analytics'

const MAX_EVENTS = 500
/** O Firebase só escreve os eventos no registro do celular com estas chaves, lidas quando o aplicativo abre. */
const TURN_ON = 'setprop log.tag.FA VERBOSE; setprop log.tag.FA-SVC VERBOSE'
const TURN_OFF = "setprop log.tag.FA ''; setprop log.tag.FA-SVC ''"

/** Lê os eventos do Google Analytics que o Firebase anota no celular quando o aplicativo os envia. */
export class AppTags {
  state: AppTagsState = { on: false, app: '', events: [] }
  /** Processos que o aplicativo já teve: o registro do celular é de todos. */
  private pids = new Map<string, Set<string>>()
  private seen = new Set<string>()
  private since = 0
  private next = 1
  /** O registro detalhado está ligado no celular. */
  private loud = false
  private quieting = Promise.resolve()

  constructor(
    private shell: (command: string) => Promise<string>,
    private onState: (state: AppTagsState) => void,
  ) {}

  private update(patch: Partial<AppTagsState>): void {
    this.state = { ...this.state, ...patch }
    this.onState(this.state)
  }

  /** Prepara o celular, antes de o aplicativo abrir. Devolve a hora dele, em segundos. */
  async prepare(): Promise<number> {
    await this.quieting
    this.loud = true
    return parseFloat((await this.shell(`${TURN_ON}; date +%s.%N`)).trim()) || 0
  }

  known(app: string, pid: string): void {
    const pids = this.pids.get(app) ?? new Set()
    for (const item of pid.split(/\s+/)) if (item) pids.add(item)
    this.pids.set(app, pids)
  }

  /** Eventos do aplicativo desde a hora dada, no relógio do celular. */
  async read(app: string, since: number): Promise<Omit<TagEvent, 'id'>[]> {
    const output = await this.shell(`pidof ${app}; echo; logcat -d -v epoch -s FA:V | grep 'Logging event'; true`)
    this.known(app, /^[\d ]*/.exec(output)![0])
    return readAppTags(output, this.pids.get(app)!).filter(({ at }) => Date.parse(at) >= since * 1000)
  }

  start(app: string, since: number): void {
    this.seen.clear()
    this.since = since
    this.update({ on: true, app, events: [] })
  }

  async tick(): Promise<void> {
    const { on, app } = this.state
    if (!on) return
    const found = await this.read(app, this.since)
    if (!this.state.on || this.state.app !== app) return
    // O celular esquece as linhas antigas: o que já foi lido fica guardado aqui.
    const fresh = found.filter((event) => {
      const key = JSON.stringify(event)
      return !this.seen.has(key) && this.seen.add(key)
    })
    if (fresh.length) this.update({ events: [...this.state.events, ...fresh.map((event) => ({ ...event, id: this.next++ }))].slice(-MAX_EVENTS) })
  }

  clear(): void {
    this.update({ events: [] })
  }

  async stop(): Promise<void> {
    if (!this.state.on) return
    this.update({ on: false })
    await this.quiet()
  }

  /** Devolve o registro do celular ao normal, se ninguém o estiver lendo. */
  quiet(): Promise<void> {
    if (!this.loud || this.state.on) return this.quieting
    this.loud = false
    // Sem o celular, não há o que desfazer: as chaves somem quando ele reinicia.
    return (this.quieting = this.shell(TURN_OFF).then(() => {}, () => {}))
  }
}
