import type { CDPSession, Page } from 'playwright-core'
import { type Picked, type Recorded } from '../../shared/recording'
import type { Viewport } from '../../shared/types'
import type { RecordableBrowser } from '../recorder'
import { BINDING, PICK, RECORDER, RECORDER_WORLD } from '../recorder-script'
import type { OpenWork } from './open'
import { HIGHLIGHT } from '../highlight'

type PickProblem = Extract<Recorded, { type: 'aviso' }>['reason']

/** Grava um teste em uma aba nova do navegador que a pessoa já tem aberto. */
export class OpenCapture implements RecordableBrowser {
  private work: OpenWork | null = null
  /** Muda a cada começo e fim: uma gravação descartada enquanto abria não continua. */
  private round = 0
  private pages = new Map<Page, CDPSession>()
  private onEvent: ((event: Recorded) => void) | null = null
  private onPick: ((picked: Picked) => void) | null = null
  /** Onde ligar, escolhido a cada gravação. */
  target: { label: string; open: () => Promise<OpenWork> } | null = null

  constructor(private site: () => { url: string; viewport: Viewport }) {}

  get url(): string {
    return this.site().url
  }

  get viewport(): Viewport {
    return this.site().viewport
  }

  get label(): string | undefined {
    return this.target?.label
  }

  async startCapture(onEvent: (event: Recorded) => void): Promise<void> {
    const { url, viewport } = this
    const round = ++this.round
    const work = await this.target!.open()
    if (round !== this.round) return work.close()
    this.work = work
    this.onEvent = onEvent
    try {
      await this.watch(work.page)
      await work.page.setViewportSize(viewport)
      await work.page.goto(url, { waitUntil: 'load', timeout: 30_000 })
    } catch (error) {
      if (round !== this.round) return
      await this.stopCapture()
      throw new Error(`A página não abriu (${(error as Error).message.split('\n')[0]}).`)
    }
  }

  private async watch(page: Page): Promise<void> {
    const session = await page.context().newCDPSession(page)
    this.pages.set(page, session)
    // Com quem escute, o Playwright não responde a caixa: quem responde é a pessoa.
    page.on('dialog', () => {})
    page.on('popup', (popup) => void this.watch(popup).catch(() => {}))
    page.on('close', () => {
      if (this.pages.delete(page) && !this.pages.size) this.onEvent?.({ type: 'aviso', reason: 'aba' })
    })
    session.on('Runtime.bindingCalled', ({ name, payload }) => {
      if (name === BINDING) this.onEvent?.(JSON.parse(payload) as Recorded)
    })
    session.on('Page.javascriptDialogClosed', ({ result }) => {
      if (!result) this.onEvent?.({ type: 'aviso', reason: 'dialogo' })
    })
    session.on('Overlay.inspectNodeRequested', ({ backendNodeId }) => void this.picked(session, backendNodeId).catch(() => this.onEvent?.({ type: 'aviso', reason: 'elemento' })))
    await session.send('Page.enable')
    await session.send('DOM.enable')
    await session.send('Overlay.enable')
    await session.send('Runtime.enable')
    await session.send('Runtime.addBinding', { name: BINDING, executionContextName: RECORDER_WORLD })
    await session.send('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER, worldName: RECORDER_WORLD, runImmediately: true })
  }

  async pickElement(onPick: (picked: Picked) => void): Promise<void> {
    const last = [...this.pages.keys()].at(-1)
    if (!last) throw new Error('A aba da gravação foi fechada.')
    this.onPick = onPick
    // O elemento pode estar em qualquer aba da gravação.
    await this.inspect('searchForNode')
    await last.bringToFront()
  }

  private async inspect(mode: 'searchForNode' | 'none'): Promise<void> {
    await Promise.all([...this.pages.values()].map((session) => session.send('Overlay.setInspectMode', { mode, highlightConfig: HIGHLIGHT })))
  }

  private async picked(session: CDPSession, backendNodeId: number): Promise<void> {
    const { onPick } = this
    this.onPick = null
    await this.inspect('none')
    await session.send('Overlay.hideHighlight')
    const { object } = await session.send('DOM.resolveNode', { backendNodeId })
    const { result } = await session.send('Runtime.callFunctionOn', { objectId: object.objectId!, functionDeclaration: PICK, returnByValue: true })
    const picked = result.value as Picked | PickProblem | null
    if (typeof picked === 'string') this.onEvent?.({ type: 'aviso', reason: picked })
    else if (picked) onPick?.(picked)
  }

  async stopCapture(): Promise<void> {
    this.onEvent = null
    this.onPick = null
    this.round++
    this.pages.clear()
    const { work } = this
    this.work = null
    await work?.close()
  }
}
