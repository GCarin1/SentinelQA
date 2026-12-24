import { appOf, KEYS, type LeafStep, type Target } from '../../shared/steps'
import { appTouch, crashNotice, matchApp, pointOf, type AppElement, type AppScreen } from '../../shared/android'
import type { TagEvent } from '../../shared/analytics'
import { tagProblem } from '../../shared/analytics-rules'
import { Cancelled, delay, NeedsPerson, POLL, STEP_TIMEOUT, StepRunner, TAG_TIMEOUT } from '../driver'

/** O que o motor pede ao celular. */
export interface Phone {
  /** Elementos da tela de agora, com o que está escrito nos campos. */
  read(): Promise<AppScreen>
  tap(x: number, y: number): Promise<void>
  hold(x: number, y: number): Promise<void>
  swipe(from: { x: number; y: number }, to: { x: number; y: number }, ms: number): Promise<void>
  key(code: number): Promise<void>
  /** Troca o texto do campo em foco. */
  setText(text: string): Promise<void>
  /** Fecha o teclado, se ele estiver aberto, e diz se estava. */
  hideKeyboard(): Promise<boolean>
  /** Fecha o aplicativo e o abre do começo. Devolve a hora do celular, em segundos. */
  launch(app: string, clear: boolean): Promise<number>
  /** Número do processo do aplicativo, ou vazio quando ele não está aberto. */
  process(app: string): Promise<string>
  /** Eventos do Google Analytics que o aplicativo enviou desde então, no relógio do celular. */
  tags(app: string, since: number): Promise<Omit<TagEvent, 'id'>[]>
}

const KEY_CODES: Record<(typeof KEYS)[number], number> = { Enter: 66, Tab: 61, Escape: 111, ArrowDown: 20, ArrowUp: 19 }
/** Rolagens para cada lado antes de desistir de um elemento. */
const MAX_SCROLLS = 25

const clean = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase()
const shape = (screen: AppScreen) => screen.elements.map(({ className, resourceId, description, text, value, box }) => [className, resourceId, description, text, value, box.x, box.y, box.width, box.height].join(' ')).join('\n')
const middle = ({ box }: AppElement) => ({ x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) })

/** Motor de automação em um aplicativo Android. */
export class AppDriver extends StepRunner {
  private loading = false
  private app = ''
  private pid = ''
  private opened = false
  /** Um evento de antes do cenário não vale para ele. */
  private since = 0

  constructor(
    private phone: Phone,
    /** Apaga os dados do aplicativo antes de abri-lo pela primeira vez. */
    private clear: boolean,
  ) {
    super()
  }

  /** O próximo cenário começa com os dados apagados de novo. */
  restart(): void {
    this.opened = false
  }

  /** Daqui em diante os dados ficam: a pessoa entrou no sistema, e apagar desfaria o login. */
  keepData(): void {
    this.clear = false
  }

  /** A tela quando ela para de mudar. */
  still(signal: AbortSignal): Promise<AppScreen> {
    return this.settle(signal)
  }

  /** Rola a maior lista da tela. Devolve false quando não há mais o que mostrar nesse sentido. */
  async scroll(down: boolean, signal: AbortSignal): Promise<boolean> {
    const screen = await this.settle(signal)
    const next = await this.roll(screen, down, signal)
    return next !== null && shape(next) !== shape(screen)
  }

  protected get busy(): boolean {
    return this.loading
  }

  override runAll(steps: LeafStep[], signal: AbortSignal, onStep?: (index: number) => void | Promise<void>) {
    this.app = appOf(steps) ?? this.app
    return super.runAll(steps, signal, onStep)
  }

  async perform(step: LeafStep, signal: AbortSignal): Promise<void> {
    if (signal.aborted) throw new Cancelled()
    try {
      const acted = await this.act(step, signal)
      if (!acted) return
      await this.settle(signal)
      // Aberto, o teclado cobre parte da tela e recebe os toques no lugar dela.
      if (await this.phone.hideKeyboard()) await this.settle(signal)
    } catch (error) {
      if (error instanceof Cancelled) throw error
      throw (await this.closed(true).catch(() => null)) ?? error
    }
    const closed = await this.closed(false)
    if (closed) throw closed
  }

  /** Devolve false quando o passo só confere, e a tela não muda por causa dele. */
  private async act(step: LeafStep, signal: AbortSignal): Promise<boolean> {
    switch (step.action) {
      case 'ver-evento': {
        let problem: string | null = null
        await this.until(signal, async () => {
          problem = tagProblem(await this.phone.tags(this.app, this.since), step.event, step.params ?? [])
          return problem === null
        }, () => problem ?? 'O celular não respondeu.', TAG_TIMEOUT)
        return false
      }
      case 'abrir-app': {
        this.app = step.app
        const at = await this.phone.launch(step.app, this.clear && !this.opened)
        if (!this.opened) this.since = at
        this.opened = true
        await this.until(signal, async () => (this.pid = await this.phone.process(step.app)) !== '' && (await this.read()).elements.some((item) => item.package === step.app), () => 'O aplicativo não abriu.')
        return true
      }
      case 'tocar':
      case 'segurar': {
        const { x, y } = await this.place(step.target, signal)
        await this.check(async () => appTouch(await this.read(), { x, y }))
        await (step.action === 'tocar' ? this.phone.tap(x, y) : this.phone.hold(x, y))
        return true
      }
      case 'preencher': {
        const { label } = step.target
        if (step.secret && !step.value) throw new NeedsPerson(`Falta informar a senha de teste para "${label}".`)
        const { x, y } = await this.place(step.target, signal)
        await this.check(async () => appTouch(await this.read(), { x, y }))
        await this.phone.tap(x, y)
        // O foco pode ir para um campo dentro do que foi tocado, e nunca para outro lugar da tela.
        await this.until(signal, async () => {
          const field = (await this.read()).elements.find((item) => item.focused)
          return !!field && x >= field.box.x && x < field.box.x + field.box.width && y >= field.box.y && y < field.box.y + field.box.height
        }, () => `"${label}" não aceita texto.`)
        await this.phone.setText(step.value)
        return true
      }
      case 'rolar-ate':
        if (!(await this.scrollTo(step.target, signal))) throw new Error(`O elemento "${step.target.label}" não foi encontrado, mesmo rolando a tela.`)
        return true
      case 'voltar-tela':
        await this.phone.key(4)
        return true
      case 'tecla': {
        const code = KEY_CODES[step.value as (typeof KEYS)[number]]
        if (!code) throw new Error(`Tecla não suportada. Use: ${KEYS.join(', ')}.`)
        if (step.value === 'Enter') await this.check(async () => appTouch(await this.read(), 'Enter'))
        await this.phone.key(code)
        return true
      }
      case 'ver-texto':
      case 'nao-ver-texto': {
        const expected = step.action === 'ver-texto'
        // A ausência só vale depois que a tela parou.
        if (!expected) await this.settle(signal, this.waits.step)
        await this.until(signal, async () => shows(await this.read(), step.value) === expected, () =>
          expected ? `O texto "${step.value}" não apareceu na tela.` : `O texto "${step.value}" apareceu na tela.`,
        )
        return false
      }
      case 'ver-elemento':
        await this.until(signal, async () => matchApp(await this.read(), step.target.selectors).length > 0, () => `O elemento "${step.target.label}" não apareceu na tela.`)
        return false
      case 'ver-valor':
        await this.until(signal, async () => {
          const screen = await this.read()
          const found = matchApp(screen, step.target.selectors)
          return found.length === 1 && clean(found[0]!.value ?? wholeText(screen, found[0]!)).includes(clean(step.value))
        }, () => `"${step.target.label}" não mostra "${step.value}".`)
        return false
      case 'ver-estado':
        await this.until(signal, async () => {
          const found = matchApp(await this.read(), step.target.selectors)
          return found.length === 1 && found[0]!.enabled === (step.state === 'habilitado')
        }, () => `"${step.target.label}" não está ${step.state}.`)
        return false
      default:
        throw new Error('Este passo não funciona em um teste de aplicativo.')
    }
  }

  private async read(): Promise<AppScreen> {
    const screen = await this.phone.read()
    this.loading = screen.elements.some(({ className }) => /ProgressBar$/.test(className))
    return screen
  }

  /** Onde tocar. O que está fora da vista em um celular menor é procurado rolando a tela. */
  private async place(target: Target, signal: AbortSignal): Promise<{ x: number; y: number }> {
    const point = pointOf(target.selectors)
    if (point) {
      const { width, height } = await this.read()
      return { x: Math.round(point.x * width), y: Math.round(point.y * height) }
    }
    let found: AppElement[] = []
    const ready = async () => {
      found = matchApp(await this.read(), target.selectors)
      return found.length === 1 && found[0]!.enabled
    }
    const problem = () =>
      found.length > 1
        ? `A tela tem ${found.length} elementos iguais a "${target.label}", e não dá para saber qual usar.`
        : found.length
          ? `"${target.label}" está desabilitado.`
          : `O elemento "${target.label}" não foi encontrado na tela.`
    try {
      await this.until(signal, ready, problem)
    } catch (error) {
      if (found.length || error instanceof Cancelled || !(await this.scrollTo(target, signal))) throw error
      if (!(await ready())) throw new Error(problem())
    }
    return middle(found[0]!)
  }

  /** Procura para baixo até o fim e depois para cima. */
  private async scrollTo(target: Target, signal: AbortSignal): Promise<boolean> {
    let screen = await this.settle(signal)
    for (const way of [-1, 1]) {
      for (let count = 0; count < MAX_SCROLLS; count++) {
        const found = matchApp(screen, target.selectors)
        if (found.length) return true
        const next = await this.roll(screen, way < 0, signal)
        if (!next) return false
        if (shape(next) === shape(screen)) break
        screen = next
      }
    }
    return false
  }

  /** A tela depois de rolar, ou null quando nada nela rola. */
  private async roll(screen: AppScreen, down: boolean, signal: AbortSignal): Promise<AppScreen | null> {
    const list = listOf(screen)
    if (!list) return null
    const x = Math.round(list.box.x + list.box.width / 2)
    const at = (part: number) => Math.round(list.box.y + list.box.height * part)
    await this.phone.swipe({ x, y: at(down ? 0.75 : 0.25) }, { x, y: at(down ? 0.25 : 0.75) }, 600)
    return this.settle(signal)
  }

  /** Espera a tela parar: duas leituras iguais, sem carregamento à vista. */
  private async settle(signal: AbortSignal, patience = Math.min(STEP_TIMEOUT, this.waits.step)): Promise<AppScreen> {
    const limit = Date.now() + patience
    let last = await this.read()
    for (;;) {
      if (signal.aborted) throw new Cancelled()
      await delay(POLL)
      const next = await this.read()
      if ((shape(next) === shape(last) && !this.loading) || Date.now() > limit) return next
      last = next
    }
  }

  /** `failed` diz que o passo já falhou: aí um aplicativo que reabriu sozinho também explica o motivo. */
  private async closed(failed: boolean): Promise<Error | null> {
    const notice = crashNotice(await this.phone.read())
    if (notice) return new Error(notice === 'fechou' ? 'O aplicativo fechou por um erro neste passo.' : 'O aplicativo parou de responder neste passo.')
    if (!this.pid) return null
    const now = await this.phone.process(this.app)
    return !now || (failed && now !== this.pid) ? new Error('O aplicativo fechou sozinho neste passo.') : null
  }
}

/** O maior bloco que rola de cima para baixo. */
export function listOf({ elements }: AppScreen): AppElement | null {
  const area = ({ box }: AppElement) => box.width * box.height
  return elements
    .filter(({ scrollable, className, box }) => scrollable && box.height > 0 && !/Horizontal|ViewPager/.test(className))
    .reduce<AppElement | null>((best, item) => (!best || area(item) > area(best) ? item : best), null)
}

const shows = ({ elements }: AppScreen, text: string) => {
  const wanted = clean(text)
  return elements.some((item) => [item.text, item.description, item.value || item.hint].some((shown) => clean(shown).includes(wanted)))
}

/** O texto do elemento e do que está dentro dele. */
const wholeText = ({ elements }: AppScreen, root: AppElement): string => {
  const inside = new Set([root.id])
  // A árvore vem na ordem: quem está dentro aparece depois.
  for (const { id, parent } of elements) if (parent !== null && inside.has(parent)) inside.add(id)
  return elements.filter(({ id }) => inside.has(id)).map(({ text, description, value }) => value || text || description).join(' ')
}
