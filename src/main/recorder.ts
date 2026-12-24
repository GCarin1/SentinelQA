import { addRecorded, checkFrom, WARNINGS, type Picked, type Recorded, type Recording } from '../shared/recording'
import { withoutDocuments } from '../shared/documents'
import type { Simulation } from '../shared/simulate'
import { gherkinLines, isCheck, type Keywords, type Step, type TestCase } from '../shared/steps'
import { parseTags } from '../shared/tags'
import type { Viewport } from '../shared/types'

/** O que a gravação precisa do navegador embutido ou do celular. */
export interface RecordableBrowser {
  /** Ausente em um site. */
  readonly where?: 'aplicativo'
  /** Endereço aberto ou pacote do aplicativo. */
  readonly url: string
  readonly viewport: Viewport
  /** Navegador da pessoa, quando não é o embutido. */
  readonly label?: string | undefined
  /** Respostas simuladas agora: o teste gravado precisa delas para repetir o que a pessoa viu. */
  readonly simulations?: Simulation[]
  startCapture(onEvent: (event: Recorded) => void): Promise<void>
  stopCapture(): Promise<void>
  pickElement(onPick: (picked: Picked) => void): Promise<void>
  /** Espera o que a pessoa já fez chegar à gravação. */
  settled?(): Promise<void>
}

const NOTHING = { site: 'Nada foi gravado ainda. Use o site ao lado.', aplicativo: 'Nada foi gravado ainda. Use o celular ao lado.' }

/** Transforma o uso do navegador embutido ou do celular em um teste, sem IA. */
export class Recorder {
  private steps: Step[] = []
  /** Passos que a gravação já traz ao começar. */
  private base = 1
  /** Caminho em que a gravação começou, quando ela continua um teste já começado. */
  private from: string | null = null
  private warning: string | null = null
  private release: (() => void) | null = null

  constructor(
    private browser: RecordableBrowser,
    /** Reserva o navegador embutido e devolve como liberar. */
    private hold: () => () => void,
    private save: (test: Pick<TestCase, 'feature' | 'name' | 'steps' | 'viewport' | 'tags'>) => TestCase,
    private emit: (state: Recording | null) => void,
    /** Mostra CPF e CNPJ pelo nome, e não pelo valor. */
    private mask: () => boolean = () => false,
    /** Aponta os passos para as telas e os fluxos guardados. */
    private prepare: (steps: Step[], start: string) => Step[] = (steps) => steps,
    private keywords: () => Keywords = () => 'pt',
  ) {}

  get state(): Recording | null {
    if (!this.release) return null
    const steps = this.mask() ? withoutDocuments({ steps: this.steps }).test.steps : this.steps
    return { lines: gherkinLines(steps, this.keywords()), hasCheck: this.steps.some(isCheck), count: Math.max(0, this.steps.length - this.base), insert: this.from !== null, where: this.where, browser: this.browser.label, warning: this.warning }
  }

  private get where() {
    return this.browser.where ?? 'site'
  }

  /** Com `into`, os passos vão para um teste aberto. `empty` diz que ele ainda não abre nenhum endereço. */
  async start(into?: { empty: boolean }): Promise<void> {
    if (this.release) throw new Error('Já existe uma gravação em andamento.')
    const { url } = this.browser
    if (!url) throw new Error(this.where === 'site' ? 'Abra o sistema testado antes de gravar.' : 'Escolha o aplicativo antes de gravar.')
    this.release = this.hold()
    this.from = into ? url : null
    this.steps = into && !into.empty ? [] : [...(this.browser.simulations ?? []).map((rule): Step => ({ action: 'simular', ...rule })), this.where === 'site' ? { action: 'abrir', url } : { action: 'abrir-app', app: url }]
    this.base = this.steps.length
    this.warning = null
    try {
      await this.browser.startCapture((event) => this.onEvent(event))
    } catch (error) {
      this.end()
      throw error
    }
    this.emit(this.state)
  }

  /** O usuário digitou outro endereço na barra. */
  opened(url: string): void {
    if (!this.release) return
    const steps = this.steps.at(-1)?.action === 'abrir' ? this.steps.slice(0, -1) : this.steps
    this.update([...steps, { action: 'abrir', url }])
  }

  async check(): Promise<void> {
    this.required()
    await this.browser.pickElement((picked) => this.release && this.update([...this.steps, ...(picked.scrolled ? [{ action: 'rolar-ate', target: picked.target } as Step] : []), checkFrom(picked)]))
  }

  /** Um passo escolhido fora da página, como a conferência de um evento. */
  add(step: Step): void {
    this.required()
    this.update([...this.steps, step])
  }

  /** O primeiro passo fica: sem o endereço o teste não teria de onde partir. */
  undo(): void {
    this.required()
    if (this.steps.length > this.base) this.update(this.steps.slice(0, -1))
  }

  async finish(feature: string, name: string, tags: string[] = []): Promise<TestCase> {
    this.required()
    if (!feature.trim() || !name.trim()) throw new Error('Preencha a funcionalidade e o cenário.')
    await this.browser.settled?.()
    if (this.steps.length <= this.base) throw new Error(NOTHING[this.where])
    const test = this.save({ feature: feature.trim(), name: name.trim(), steps: this.prepare(this.steps, ''), viewport: this.browser.viewport, ...(tags.length && { tags: parseTags(tags.join(' ')) }) })
    await this.discard()
    return test
  }

  /** Termina e devolve os passos, sem salvar nenhum teste. */
  async take(): Promise<Step[]> {
    this.required()
    if (this.steps.length <= this.base) throw new Error(NOTHING[this.where])
    const steps = this.prepare(this.steps, this.from ?? '')
    await this.discard()
    return steps
  }

  async discard(): Promise<void> {
    if (!this.release) return
    try {
      await this.browser.stopCapture()
    } finally {
      this.end()
    }
  }

  private required(): void {
    if (!this.release) throw new Error('Nenhuma gravação em andamento.')
  }

  private end(): void {
    this.release?.()
    this.release = null
    this.steps = []
    this.emit(null)
  }

  /** O celular saiu do cabo no meio da gravação. */
  lost(): void {
    this.onEvent({ type: 'aviso', reason: 'desligado' })
  }

  private onEvent(event: Recorded): void {
    if (!this.release) return
    if (event.type !== 'aviso') return this.update(addRecorded(this.steps, event))
    this.warning = WARNINGS[event.reason]
    this.emit(this.state)
  }

  private update(steps: Step[]): void {
    this.steps = steps
    this.warning = null
    this.emit(this.state)
  }
}
