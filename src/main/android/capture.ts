import { appTarget, crashNotice, type AndroidInput, type AppElement, type AppScreen } from '../../shared/android'
import type { Picked, Recorded } from '../../shared/recording'
import type { Target } from '../../shared/steps'
import { delay } from '../driver'
import type { RecordableBrowser } from '../recorder'
import type { Android } from './index'

const HOME = /launcher|systemui|\.home$/i
const FIELD = 'Campo'

/** Transforma o que a pessoa faz na imagem do celular em passos de um teste. */
export class AppCapture implements RecordableBrowser {
  readonly where = 'aplicativo'
  private onEvent: ((event: Recorded) => void) | null = null
  private onPick: ((picked: Picked) => void) | null = null
  /** A pessoa rolou a tela depois do último elemento usado. */
  private scrolled = false
  /** Campo em uso. O endereço dele não muda por causa do que foi escrito. */
  private field: { path: string; target: Target; secret: string; last: string } | null = null
  private size = { width: 0, height: 0 }

  constructor(
    private android: Android,
    /** Apaga os dados do aplicativo antes de começar. */
    private clear: () => boolean,
  ) {}

  get url(): string {
    return this.android.state.app?.package ?? ''
  }

  get viewport() {
    return this.size
  }

  async startCapture(onEvent: (event: Recorded) => void): Promise<void> {
    const { phone } = this.android
    await phone.launch(this.url, this.clear())
    this.scrolled = false
    this.field = null
    this.onEvent = onEvent
    this.android.intercept = (input, act) => this.handle(input, act)
    const { width, height } = await phone.read()
    this.size = { width, height }
    await this.closeKeyboard(1000)
  }

  async stopCapture(): Promise<void> {
    this.android.intercept = null
    this.onEvent = null
    this.stopPicking()
  }

  /** Os toques e as letras que ainda estão a caminho entram na gravação. */
  settled(): Promise<void> {
    return this.android.idle()
  }

  async pickElement(onPick: (picked: Picked) => void): Promise<void> {
    if (this.onPick) return this.stopPicking()
    this.onPick = onPick
    this.android.setPicking(true)
  }

  private stopPicking(): void {
    this.onPick = null
    this.android.setPicking(false)
  }

  private warn(reason: Extract<Recorded, { type: 'aviso' }>['reason']): void {
    this.onEvent?.({ type: 'aviso', reason })
  }

  private async handle(input: AndroidInput, act: () => Promise<void>): Promise<void> {
    switch (input.type) {
      case 'tocar':
      case 'segurar': {
        const screen = await this.android.phone.read()
        if (this.onPick) return this.pick(screen, input.x, input.y)
        this.correct(screen)
        // O toque cairia no teclado, e não no que está atrás dele.
        if (await this.android.phone.hideKeyboard()) return this.warn('teclado')
        await act()
        if (HOME.test(screen.package)) return this.warn((await this.crashed(screen)) ? 'erro' : 'fora')
        // A janela de erro do Android não faz parte do caminho que o teste repete.
        if (crashNotice(screen)) return this.warn('erro')
        const { target, element, sure } = appTarget(screen, input.x, input.y)
        this.onEvent?.({ type: input.type, target, scrolled: this.scrolled && sure })
        if (!sure) this.warn('ponto')
        this.scrolled = false
        const typing = element?.kind === FIELD
        this.field = typing ? { path: element.path, target, secret: '', last: element.value ?? '' } : null
        // Aberto, o teclado cobre parte da tela. A pessoa digita no do computador, e o teste repete assim.
        await this.closeKeyboard(typing ? 1500 : 400)
        if (!typing && (await this.crashed())) this.warn('erro')
        return
      }
      case 'texto':
        await act()
        return this.typed((secret) => secret + input.text)
      case 'arrastar': {
        await act()
        const side = Math.abs(input.to.x - input.from.x) > Math.abs(input.to.y - input.from.y)
        if (side) this.warn('lado')
        else this.scrolled = true
        return
      }
      case 'tecla': {
        if (input.key === 'apagar') {
          await act()
          return this.typed((secret) => [...secret].slice(0, -1).join(''))
        }
        this.correct(await this.android.phone.read())
        await act()
        switch (input.key) {
          case 'voltar':
            await delay(300)
            if (HOME.test((await this.android.phone.read()).package)) return this.warn('fora')
            return this.onEvent?.({ type: 'voltar-tela' })
          case 'inicio':
            return this.warn('fora')
          case 'enter':
            return this.onEvent?.({ type: 'tecla', value: 'Enter', target: null })
          default:
            return this.warn('tecla')
        }
      }
    }
  }

  /** O aplicativo deu erro: a janela do Android avisa, ou ele nem está mais aberto. */
  private async crashed(screen?: AppScreen): Promise<boolean> {
    const { phone } = this.android
    return !(await phone.process(this.url)) || crashNotice(screen ?? (await phone.read())) !== null
  }

  private pick(screen: AppScreen, x: number, y: number): void {
    const picked = this.onPick!
    const { target, element, sure } = appTarget(screen, x, y)
    // Sem um elemento conhecido não há o que conferir: a pessoa pode escolher outro.
    if (!element || !sure) return this.warn('elemento')
    this.stopPicking()
    picked({ text: element.text, target, scrolled: this.scrolled })
    this.scrolled = false
  }

  /** Guarda o que ficou no campo, que pode ter mudado o que a pessoa digitou. */
  private async typed(secretOf: (before: string) => string): Promise<void> {
    await delay(150)
    const screen = await this.android.phone.read()
    const focused = screen.elements.find((element) => element.focused)
    if (!focused) return this.warn('tecla')
    if (this.field?.path !== focused.path) {
      const { target } = appTarget(screen, focused.box.x + focused.box.width / 2, focused.box.y + focused.box.height / 2)
      this.field = { path: focused.path, target, secret: '', last: '' }
    }
    this.field.secret = focused.password ? secretOf(this.field.secret) : ''
    this.fill(focused)
  }

  /** Um campo que formata aos poucos pode terminar depois da última leitura. */
  private correct(screen: AppScreen): void {
    const now = screen.elements.find(({ path, focused }) => focused && path === this.field?.path)
    if (now && !now.password && now.value !== this.field!.last) this.fill(now)
  }

  private fill({ password, value = '' }: AppElement): void {
    const field = this.field!
    field.last = value
    this.onEvent?.({ type: 'preencher', target: field.target, value: password ? field.secret : value, secret: password })
  }

  /** O teclado leva um instante para abrir. */
  private async closeKeyboard(wait: number): Promise<void> {
    const until = Date.now() + wait
    do {
      if (await this.android.phone.hideKeyboard()) return
      await delay(150)
    } while (Date.now() < until)
  }
}
