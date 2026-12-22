import type { Draft, NetworkDetail, Viewport } from '../../shared/types'

export const MAX_ENTRIES = 500
export const MAX_BODY = 64 * 1024

/** O que o motor de automação precisa de um navegador, seja ele embutido ou externo. */
export interface BrowserPort {
  readonly url: string
  readonly viewport: Viewport
  /** Carregamento ou requisição de dados em andamento. */
  readonly busy: boolean
  /** Servidores que a página usa: o dela e os das APIs que ela chamou. */
  readonly hosts: Set<string>
  /** Abre o endereço ou lança o motivo da falha. */
  open(url: string): Promise<void>
  evaluate<T>(expression: string): Promise<T>
  click(x: number, y: number): Promise<void>
  insertText(text: string): Promise<void>
  pressKey(key: string): Promise<void>
  fetch(url: string, method: string, body: string | undefined, signal: AbortSignal): Promise<{ status: number; body: string }>
  detail(requestId: number): NetworkDetail | null
  failures(): NetworkDetail[]
  consoleErrors(): string[]
  /** Evidência do estado atual, para bugs relatados pela IA. */
  draft(title: string, requestId?: number): Promise<Draft>
  /** Página como está agora, em JPEG. */
  screenshot(): Promise<Buffer>
  /** Recomeça com a sessão do início. Ausente no embutido, onde a sessão é a da pessoa. */
  reset?(): Promise<void>
  /** Miniatura da página em data URL. */
  preview(): Promise<string>
}

export function normalizeUrl(input: string): string {
  const text = input.trim()
  if (!text) throw new Error('Informe um endereço.')
  const hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(text)
  const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/i.test(text)
  const url = URL.parse(hasScheme ? text : `${local ? 'http' : 'https'}://${text}`)
  if (!url) throw new Error(`Este endereço não é válido: ${text}`)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Só é possível abrir endereços http e https.')
  }
  return url.href
}

export const isData = (type: string) => /^(xhr|fetch)$/i.test(type)
export const hasFailed = (entry: NetworkDetail) => entry.error !== null || (entry.status ?? 0) >= 400

export function hostsOf(pageUrl: string, network: NetworkDetail[]): Set<string> {
  const urls = [pageUrl, ...network.filter((entry) => isData(entry.type)).map((entry) => entry.url)]
  return new Set(urls.filter((url) => /^https?:/i.test(url)).map((url) => new URL(url).host))
}
