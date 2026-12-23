import { isPackage, type AndroidApp, type AndroidFrame, type AppElement, type AppScreen, type Box } from '../../shared/android'
import { APP_ELEMENT_IMAGE, APP_IMAGE, appElementInfo, appEvidence, crashRecord, elementTitle, foreign, nowOnScreen, NO_IMAGE, readFront } from '../../shared/app-bug'
import type { AppEvidence, Draft, Viewport } from '../../shared/types'

interface Look {
  screen: AppScreen
  /** Telas abertas, de `dumpsys activity`. */
  front: string
  /** Janelas visíveis, de `dumpsys window`. */
  windows: string
}

/** O que basta de `dumpsys window` para saber de quem é cada janela visível, e qual aplicativo é a tela inicial. */
export const WINDOWS =
  "dumpsys window | grep -E '^WINDOW MANAGER|mCurrentFocus|Window #|package=|ty=|isVisible=|isReadyForDisplay'; echo HOME=$(cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME | tail -n 1)"

/** Tela e imagem do mesmo momento, com o que estava à vista antes e depois. */
export interface Taken {
  png: Buffer | null
  before: Look
  after: Look
  at: string
}

/** O que a pessoa ou o agente mandam para o relato, já conferido. Sem imagem, `notice` diz o motivo. */
export interface AppShot {
  app: AppEvidence
  viewport: Viewport
  at: string
  png: Buffer | null
  /** Null quando a tela não é do aplicativo. */
  screen: AppScreen | null
}

interface Phone {
  shell(command: string): Promise<string>
  describe(name: string): Promise<AndroidApp>
  /** Aplicativo escolhido na página. */
  chosen(): string | null
  device(): string
  toFrame(png: Buffer): AndroidFrame
  crop(png: Buffer, box: Box): string | null
  /** Tira as senhas de teste. Vem antes de qualquer corte, que deixaria metade de uma. */
  clean(text: string): string
}

/** O sistema não separa as telas por aplicativo: cada captura é conferida antes de entrar em um relato. */
export class AppReporter {
  private held: Taken | null = null

  constructor(private phone: Phone) {}

  /** A imagem parada da inspeção, que o relato do elemento usa. */
  hold(taken: Taken | null): void {
    this.held = taken
  }

  get still(): Taken {
    if (!this.held) throw new Error('A imagem parada não vale mais. Inspecione de novo.')
    return this.held
  }

  /** O fechamento por erro mais recente, no relógio do celular. `age`, em segundos, deixa de fora o que é de antes. */
  async crash(name: string, age?: number): Promise<{ at: number; text: string } | null> {
    if (!isPackage(name)) return null
    const output = await this.phone.shell('date +%s; logcat -b crash -d -v epoch || true')
    const end = output.indexOf('\n')
    return crashRecord(output.slice(end + 1), Number(output.slice(0, end)), name, age, (text) => this.phone.clean(text))
  }

  /** Aplicativo do relato: o escolhido ou, sem escolha, o que está na frente. */
  private subject({ after }: Taken): string {
    const front = after.screen.package
    const name = this.phone.chosen() ?? (isPackage(front) && !/launcher|systemui/i.test(front) ? front : null)
    if (!name) throw new Error('Abra o aplicativo em que o problema acontece.')
    return name
  }

  async check(taken: Taken, wanted?: string, age?: number): Promise<AppShot> {
    const name = wanted ?? this.subject(taken)
    // Sem a versão ou o registro, o relato ainda serve.
    const [version, crash] = await Promise.all([this.phone.describe(name).then((app) => app.version, () => ''), this.crash(name, age).catch(() => null)])
    const problem = [taken.before, taken.after].map(({ screen, front, windows }) => foreign(screen, readFront(front, name), windows, name)).find(Boolean)
    const front = readFront(taken.after.front, name)
    const { screen } = taken.after
    const frame = !problem && taken.png ? this.phone.toFrame(taken.png) : null
    return {
      app: {
        package: name,
        version,
        activity: front.package === name ? front.activity : '',
        device: this.phone.device(),
        element: null,
        steps: [],
        crash: crash?.text ?? null,
        notice: problem ? NO_IMAGE[problem] : !frame?.width ? NO_IMAGE.falhou : !frame.dataUrl ? NO_IMAGE.protegida : null,
      },
      viewport: frame?.width ? { width: frame.width, height: frame.height } : { width: screen.width, height: screen.height },
      at: taken.at,
      png: frame?.dataUrl ? taken.png : null,
      screen: problem ? null : screen,
    }
  }

  /** O celular não respondeu na hora do relato: vale o que já se sabe. */
  unseen(name: string): AppShot {
    return {
      app: { package: name, version: '', activity: '', device: this.phone.device(), element: null, steps: [], crash: null, notice: NO_IMAGE.falhou },
      viewport: { width: 0, height: 0 },
      at: new Date().toISOString(),
      png: null,
      screen: null,
    }
  }

  draft({ app, viewport, at, png }: AppShot, element: AppElement | null, title?: string): Omit<Draft, 'id'> {
    const info = element && appElementInfo(element)
    const crop = png && info ? this.phone.crop(png, info.box) : null
    return {
      title: title ?? (element ? elementTitle(element, (text) => this.phone.clean(text)) : `Problema na tela ${app.activity.split('.').at(-1) || app.package}`),
      evidence: appEvidence({ ...app, element: info }, viewport, at),
      images: [
        ...(png ? [{ name: APP_IMAGE, label: 'Tela do celular', dataUrl: `data:image/png;base64,${png.toString('base64')}` }] : []),
        ...(crop ? [{ name: APP_ELEMENT_IMAGE, label: 'Elemento', dataUrl: crop }] : []),
      ],
    }
  }
}

/** A última tela só explica o fechamento que veio logo depois dela. */
const FRESH = 15_000

interface Seen {
  png: Buffer
  activity: string
  at: string
}

export interface Closed {
  package: string
  at: string
  text: string
  last: Seen | null
}

/**
 * Acompanha o aplicativo escolhido enquanto a página está aberta: guarda na memória a última tela confirmada
 * e percebe quando ele fecha por um erro.
 */
export class CrashWatch {
  private name: string | null = null
  /** Segundo, no relógio do celular, a partir do qual um fechamento é novo. */
  private since: number | null = null
  private mark = ''
  private last: Seen | null = null
  closed: Closed | null = null

  constructor(
    private phone: Pick<Phone, 'shell'> & { png(): Promise<Buffer | null> },
    private reporter: Pick<AppReporter, 'crash'>,
    private onChange: () => void,
  ) {}

  /** Outro aplicativo ou outro celular: nada do anterior fica. */
  async begin(name: string | null): Promise<void> {
    this.forget()
    this.name = name
    if (name) this.since = Number((await this.phone.shell('date +%s').catch(() => '')).trim()) || null
  }

  forget(): void {
    this.name = null
    this.since = null
    this.mark = ''
    this.last = null
    this.dismiss()
  }

  /** Ninguém está olhando: a última tela não fica guardada. */
  pause(): void {
    this.last = null
  }

  dismiss(): void {
    if (!this.closed) return
    this.closed = null
    this.onChange()
  }

  /** `current` diz se o celular continua com a mesma pessoa e o mesmo aplicativo. */
  async tick(name: string, current: () => boolean): Promise<void> {
    if (!isPackage(name)) return
    if (name !== this.name) {
      this.forget()
      this.name = name
    }
    const pattern = name.replaceAll('.', '\\.')
    // Os `:` e `,` depois do nome deixam de fora aplicativos de nome parecido.
    const marks = `logcat -b crash -d -v epoch | grep -E 'Process: ${pattern}[,:]|>>> ${pattern}(:[^ ]*)? <<<' | tail -n 1`
    // Só a linha que identifica o fechamento sai do celular aqui. O registro inteiro é lido quando há um novo.
    const output = await this.phone.shell(`date +%s; ${WINDOWS}; ${marks}; true`)
    if (!current() || this.name !== name) return
    const now = Number(/^\d+/.exec(output)?.[0])
    if (!now) return
    this.since ??= now
    const mark = markOf(output)
    if (mark !== this.mark && Number(/\d+/.exec(mark)?.[0]) >= this.since) {
      const found = await this.reporter.crash(name)
      if (!current() || this.name !== name) return
      this.mark = mark
      if (found && found.at >= this.since) {
        const at = Date.now() - (now - found.at) * 1000
        const { last } = this
        this.closed = { package: name, at: new Date(at).toISOString(), text: found.text, last: last && at - Date.parse(last.at) < FRESH ? last : null }
        this.last = null
        this.onChange()
        return
      }
    }
    const activity = focused(output, name)
    if (!activity) return
    const png = await this.phone.png()
    const later = await this.phone.shell(`${WINDOWS}; ${marks}; true`)
    // Um aplicativo que fechou e reabriu nesse meio-tempo já mostra outra tela.
    if (png && focused(later, name) === activity && markOf(later) === mark && current() && this.name === name) this.last = { png, activity, at: new Date().toISOString() }
  }
}

const markOf = (output: string) => output.split(/\r?\n/).find((line) => /(AndroidRuntime|DEBUG)\s*:/.test(line)) ?? ''

/** Tela com o foco, quando só há o aplicativo à vista. As notificações abertas tiram o foco dele. */
function focused(output: string, name: string): string | null {
  const line = nowOnScreen(output).split(/\r?\n/).find((item) => /mCurrentFocus=(?!null)/.test(item)) ?? ''
  const [, owner, activity] = /\s([\w.]+)\/([\w.$]+)\}?\s*$/.exec(line) ?? []
  if (owner !== name || foreign({ package: name } as AppScreen, { package: name, activity: '', inTask: true }, output, name)) return null
  return activity!.startsWith('.') ? owner + activity : activity!
}
