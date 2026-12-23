import { isPackage, type AndroidApp, type AndroidFrame, type AppElement, type AppScreen, type Box } from '../../shared/android'
import { APP_ELEMENT_IMAGE, APP_IMAGE, appElementInfo, appEvidence, crashRecord, NO_IMAGE, ownScreen, readFront } from '../../shared/app-bug'
import type { AppEvidence, Draft, Viewport } from '../../shared/types'

/** Tela e imagem do mesmo momento, com o que estava na frente antes e depois. */
export interface Taken {
  png: Buffer | null
  before: { screen: AppScreen; front: string }
  after: { screen: AppScreen; front: string }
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
    const output = await this.phone.shell('date +%s; logcat -b crash -d -v epoch || true').catch(() => '')
    const end = output.indexOf('\n')
    return crashRecord(output.slice(end + 1), Number(output.slice(0, end)), name, age)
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
    const [{ version }, crash] = await Promise.all([this.phone.describe(name), this.crash(name, age)])
    const fronts = [taken.before, taken.after].map(({ screen, front }) => ({ screen, front: readFront(front, name) }))
    const own = fronts.every(({ screen, front }) => ownScreen(screen, front, name, crash !== null))
    const { front } = fronts[1]!
    const { screen } = taken.after
    const frame = own && taken.png ? this.phone.toFrame(taken.png) : null
    return {
      app: {
        package: name,
        version,
        activity: front.package === name ? front.activity : '',
        device: this.phone.device(),
        element: null,
        steps: [],
        crash: crash?.text ?? null,
        notice: !own ? NO_IMAGE.outro : !frame?.width ? NO_IMAGE.falhou : !frame.dataUrl ? NO_IMAGE.protegida : null,
      },
      viewport: frame?.width ? { width: frame.width, height: frame.height } : { width: screen.width, height: screen.height },
      at: taken.at,
      png: frame?.dataUrl ? taken.png : null,
      screen: own ? screen : null,
    }
  }

  draft({ app, viewport, at, png }: AppShot, element: AppElement | null, title?: string): Omit<Draft, 'id'> {
    const info = element && appElementInfo(element)
    const crop = png && info ? this.phone.crop(png, info.box) : null
    return {
      title: title ?? (info ? `Problema em ${(info.label || info.kind).replace(/\s+/g, ' ').slice(0, 50)}` : `Problema na tela ${app.activity.split('.').at(-1) || app.package}`),
      evidence: appEvidence({ ...app, element: info }, viewport, at),
      images: [
        ...(png ? [{ name: APP_IMAGE, label: 'Tela do celular', dataUrl: `data:image/png;base64,${png.toString('base64')}` }] : []),
        ...(crop ? [{ name: APP_ELEMENT_IMAGE, label: 'Elemento', dataUrl: crop }] : []),
      ],
    }
  }
}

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
    // Só a linha que identifica o fechamento sai do celular aqui. O registro inteiro é lido quando há um novo.
    const output = await this.phone.shell(`date +%s; dumpsys window | grep mCurrentFocus; logcat -b crash -d -v epoch | grep -E 'Process: ${pattern}[,:]|>>> ${pattern}(:[^ ]*)? <<<' | tail -n 1; true`)
    if (!current() || this.name !== name) return
    const now = Number(/^\d+/.exec(output)?.[0])
    if (!now) return
    this.since ??= now
    const mark = output.split(/\r?\n/).find((line) => /(AndroidRuntime|DEBUG)\s*:/.test(line)) ?? ''
    if (mark && mark !== this.mark) {
      const found = await this.reporter.crash(name)
      if (!current() || this.name !== name) return
      this.mark = mark
      if (found && found.at >= this.since) {
        this.closed = { package: name, at: new Date(Date.now() - (now - found.at) * 1000).toISOString(), text: found.text, last: this.last }
        this.last = null
        this.onChange()
        return
      }
    }
    const activity = focused(output, name)
    if (!activity) return
    const png = await this.phone.png()
    const after = focused(await this.phone.shell('dumpsys window | grep mCurrentFocus; true'), name)
    if (png && after === activity && current() && this.name === name) this.last = { png, activity, at: new Date().toISOString() }
  }
}

/** Tela com o foco, quando é do aplicativo. As notificações abertas tiram o foco dele. */
function focused(output: string, name: string): string | null {
  const line = output.split(/\r?\n/).find((item) => /mCurrentFocus=(?!null)/.test(item)) ?? ''
  const [, owner, activity] = /\s([\w.]+)\/([\w.$]+)\}?\s*$/.exec(line) ?? []
  return owner === name ? (activity!.startsWith('.') ? owner + activity : activity!) : null
}
