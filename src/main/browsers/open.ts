import { readFileSync } from 'node:fs'
import { connect as dial } from 'node:net'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Browser, type Page } from 'playwright-core'
import { inspectAddress, OPEN_BASE, type OpenBrowserId, type OpenBrowsersState } from '../../shared/browsers'
import { OwnTabs } from './own-tabs'

/** Tempo para a pessoa autorizar na janela do navegador. */
const CONSENT_TIMEOUT = 90_000

/** Uma aba nova para um teste, um agente ou uma gravação. */
export interface OpenWork {
  page: Page
  /** Fecha a aba e as que ela abriu. */
  close(): Promise<void>
}

interface Link {
  tabs: OwnTabs
  browser: Browser
}

/** Pasta de dados do navegador do dia a dia. Só o arquivo com a porta é lido. */
function userData(id: OpenBrowserId): string {
  const override = process.env['SENTINELQA_NAVEGADOR_ABERTO']
  if (override) return override
  const edge = id === 'edge-aberto'
  if (process.platform === 'win32') return join(process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'), ...(edge ? ['Microsoft', 'Edge'] : ['Google', 'Chrome']), 'User Data')
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', ...(edge ? ['Microsoft Edge'] : ['Google', 'Chrome']))
  return join(homedir(), '.config', edge ? 'microsoft-edge' : 'google-chrome')
}

/** Endereço que o navegador publica enquanto a pessoa mantém a opção ligada. */
function published(id: OpenBrowserId): { port: number; path: string } | null {
  try {
    const [port, path] = readFileSync(join(userData(id), 'DevToolsActivePort'), 'utf8').trim().split(/\r?\n/)
    return Number(port) > 0 && path?.startsWith('/devtools/browser') ? { port: Number(port), path } : null
  } catch {
    return null
  }
}

/** O arquivo com a porta pode ter sobrado de um navegador que já fechou. */
const answers = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = dial({ host: '127.0.0.1', port, timeout: 3000 })
    const end = (ok: boolean) => {
      socket.destroy()
      resolve(ok)
    }
    socket.once('connect', () => end(true)).once('error', () => end(false)).once('timeout', () => end(false))
  })

/**
 * Ligação ao Edge ou ao Chrome que a pessoa já tem aberto. Quem liga a opção e autoriza é ela, no próprio navegador.
 * Uma ligação por navegador, que vale até a pessoa desligar ou fechar o SentinelQA.
 */
export class OpenBrowsers {
  private links = new Map<OpenBrowserId, Link>()
  private connecting = new Map<OpenBrowserId, { done: Promise<Link>; cancel: () => void }>()

  constructor(
    private emit: (state: OpenBrowsersState) => void,
    private timeout = CONSENT_TIMEOUT,
  ) {}

  get state(): OpenBrowsersState {
    const of = (id: OpenBrowserId) => (this.links.has(id) ? 'ligado' : this.connecting.has(id) ? 'aguardando' : 'desligado')
    return { 'edge-aberto': of('edge-aberto'), 'chrome-aberto': of('chrome-aberto') }
  }

  /** Espera a autorização da pessoa, se ainda não há uma ligação. */
  async connect(id: OpenBrowserId): Promise<void> {
    await this.link(id)
  }

  /** Abre uma aba com a sessão da pessoa. Só usa uma ligação que ela já fez: um agendamento ou a IDE não pedem autorização. */
  async work(id: OpenBrowserId): Promise<OpenWork> {
    const link = this.links.get(id)
    if (!link) throw new Error(`O ${OPEN_BASE[id].name} aberto não está ligado ao SentinelQA. Ligue em Testes > Como executar ou nas opções do agente.`)
    const context = link.browser.contexts()[0]!
    const page = await context.newPage()
    try {
      const session = await context.newCDPSession(page)
      const { targetInfo } = await session.send('Target.getTargetInfo')
      await session.detach()
      return { page, close: () => link.tabs.closeWork(targetInfo.targetId) }
    } catch (error) {
      await page.close().catch(() => {})
      throw error
    }
  }

  /** Fecha as abas do SentinelQA. O navegador e as outras abas continuam. */
  async disconnect(id: OpenBrowserId): Promise<void> {
    this.connecting.get(id)?.cancel()
    const link = this.links.get(id)
    if (!link) return
    this.forget(id, link)
    await link.tabs.finish()
  }

  async disconnectAll(): Promise<void> {
    await Promise.all((['edge-aberto', 'chrome-aberto'] as const).map((id) => this.disconnect(id)))
  }

  private link(id: OpenBrowserId): Promise<Link> {
    const link = this.links.get(id)
    if (link) return Promise.resolve(link)
    const pending = this.connecting.get(id)
    if (pending) return pending.done
    const controller = new AbortController()
    const done = this.start(id, controller.signal)
      .then((made) => {
        this.links.set(id, made)
        made.browser.on('disconnected', () => this.forget(id, made))
        return made
      })
      .finally(() => {
        this.connecting.delete(id)
        this.emit(this.state)
      })
    this.connecting.set(id, { done, cancel: () => controller.abort() })
    this.emit(this.state)
    return done
  }

  private forget(id: OpenBrowserId, link: Link): void {
    if (this.links.get(id) !== link) return
    this.links.delete(id)
    this.emit(this.state)
  }

  private async start(id: OpenBrowserId, signal: AbortSignal): Promise<Link> {
    const name = OPEN_BASE[id].name
    const place = published(id)
    if (!place || !(await answers(place.port)))
      throw new Error(`O ${name} não está aberto com o acesso ligado. Abra ${inspectAddress(id)} nele, marque a opção de depuração remota e tente de novo. Se ela não aparecer, a empresa pode ter desativado o recurso.`)
    if (signal.aborted) throw new Error('A ligação foi cancelada.')
    const socket = new WebSocket(`ws://127.0.0.1:${place.port}${place.path}`)
    await new Promise<void>((resolve, reject) => {
      const fail = (text: string) => {
        clearTimeout(timer)
        // Fechar avisa um erro, que esconderia o motivo.
        reject(new Error(text))
        socket.close()
      }
      const timer = setTimeout(() => fail(`O ${name} não recebeu a autorização a tempo. Tente de novo e autorize na janela dele.`), this.timeout)
      signal.addEventListener('abort', () => fail('A ligação foi cancelada.'), { once: true })
      socket.addEventListener('open', () => {
        clearTimeout(timer)
        resolve()
      })
      socket.addEventListener('error', () => fail(`O ${name} não autorizou a ligação.`))
    })
    const tabs = new OwnTabs(socket)
    try {
      // Sem os ajustes do Playwright: downloads, tema e fontes continuam os da pessoa.
      return { tabs, browser: await chromium.connectOverCDP(tabs, { noDefaults: true, timeout: 30_000 }) }
    } catch (error) {
      tabs.close()
      throw new Error(`A ligação com o ${name} falhou: ${(error as Error).message.split('\n')[0]}`)
    }
  }
}
