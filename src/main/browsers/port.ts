import { NETWORK_SPEED, OFFLINE_NOTE } from '../../shared/condition'
import type { NetworkCondition } from '../../shared/preferences'
import type { DefectPlace } from '../driver-scripts'
import type { TagEvent } from '../../shared/analytics'
import type { Simulation } from '../../shared/simulate'
import type { SecurityReport } from '../../shared/security'
import type { Draft, NetworkDetail, Viewport } from '../../shared/types'

export const MAX_ENTRIES = 500
export const MAX_BODY = 64 * 1024
/** A resposta de um passo de API é lida quase inteira: um JSON cortado não teria como ser conferido. */
export const MAX_RESPONSE = 5 * 1024 * 1024

/** Paradas do mouse no caminho de um arrasto. */
export const DRAG_STEPS = 8

export interface ApiRequest {
  url: string
  method: string
  headers?: Record<string, string>
  body?: string
}

/** Cabeçalhos de um passo de API. Sem tipo declarado, o corpo é JSON. */
export const headersOf = ({ headers = {}, body }: ApiRequest): Record<string, string> => ({
  ...(body && !Object.keys(headers).some((name) => /^content-type$/i.test(name)) ? { 'Content-Type': 'application/json' } : {}),
  ...headers,
})

/** O que o motor de automação precisa de um navegador, seja ele embutido ou externo. */
export interface BrowserPort {
  readonly url: string
  readonly viewport: Viewport
  /** Carregamento ou requisição de dados em andamento. */
  readonly busy: boolean
  /** Servidores que a página usa: o dela e os das APIs que ela chamou. */
  readonly hosts: Set<string>
  /** Abre o endereço ou lança o motivo da falha. `patience` é o prazo, em ms. */
  open(url: string, signal?: AbortSignal, patience?: number): Promise<void>
  evaluate<T>(expression: string): Promise<T>
  /** `count` 2 é o duplo clique. */
  click(x: number, y: number, count?: 1 | 2): Promise<void>
  hover(x: number, y: number): Promise<void>
  /** Aperta o botão do mouse e o segura. */
  hold(x: number, y: number): Promise<void>
  /** Leva o que está seguro até o ponto e solta. */
  drop(x: number, y: number): Promise<void>
  insertText(text: string): Promise<void>
  /** Põe o arquivo no campo que a última leitura achou. */
  putFile(path: string): Promise<void>
  pressKey(key: string): Promise<void>
  /** `follow` confere cada redirecionamento antes de ele acontecer, e lança para impedir. */
  fetch(request: ApiRequest, signal: AbortSignal, patience?: number, follow?: (url: string) => void): Promise<{ status: number; body: string }>
  /** Problemas de segurança visíveis no que a página já recebeu, sem pedir nada ao site. */
  checkSecurity(): Promise<SecurityReport>
  /** Páginas cujas chamadas e cujo console não podem sair daqui, como as de um site fora da lista do agente. */
  unseen: ((page: string) => boolean) | null
  detail(requestId: number): NetworkDetail | null
  failures(): NetworkDetail[]
  /** Eventos do Google Analytics enviados desde então, em milissegundos. */
  tags(since: number): TagEvent[]
  consoleErrors(): string[]
  /** Evidência do estado atual, para bugs relatados pela IA. Em um defeito de tela, `place` diz onde ele está. */
  draft(title: string, requestId?: number, place?: DefectPlace): Promise<Draft>
  /** Troca as respostas simuladas. Uma lista vazia volta às respostas reais. */
  simulate(rules: Simulation[]): Promise<void>
  /** Página em PNG, no tamanho do viewport e com as animações paradas. O que casa com `ignore` sai coberto. */
  stillShot(ignore: string[]): Promise<Buffer>
  /** Página como está agora, em JPEG. */
  screenshot(): Promise<Buffer>
  /** Sai da página aberta: fecha a aba que um link abriu ou volta. Quem chama confere onde ficou. */
  leave(): Promise<void>
  /** Recomeça com a sessão do início. Ausente no embutido, onde a sessão é a da pessoa. */
  reset?: (() => Promise<void>) | undefined
  /** A sessão de agora passa a ser a do início: o login da pessoa vale para os próximos cenários. */
  keepSession?(): Promise<void>
  /** Avisa que a pessoa assumiu a página, ou que a devolveu. Só o embutido precisa saber. */
  attend?(here: boolean): void
  /** Traz a janela para a frente, quando ela é separada do aplicativo. */
  focus?(): Promise<void>
  /** Miniatura da página em data URL. */
  preview(): Promise<string>
}

/** Um passo de API sai por fora da página, onde o navegador não aplica a condição de rede. Aqui ela é repetida pela conta. */
export async function inCondition<T extends { body: string }>(condition: NetworkCondition, signal: AbortSignal, patience: number, send: () => Promise<T>): Promise<T> {
  if (!condition) return send()
  const { offline, latency, downloadThroughput } = NETWORK_SPEED[condition]
  if (offline) throw new Error(`A requisição não saiu. ${OFFLINE_NOTE}`)
  const response = await send()
  const slower = latency + (Buffer.byteLength(response.body) / downloadThroughput) * 1000
  await new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop)
      if (slower > patience) reject(new Error(`A resposta não chegou em ${patience / 1000} segundos.`))
      else resolve()
    }, Math.min(slower, patience))
    if (signal.aborted) stop()
    else signal.addEventListener('abort', stop, { once: true })
  })
  return response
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

/** Endereço de um passo de requisição, que pode ser um caminho da página aberta. */
export const requestUrl = (url: string, page: string): string => normalizeUrl(new URL(url, page || undefined).href)

export const isData = (type: string) => /^(xhr|fetch)$/i.test(type)
/** A página mudou, cancelou a chamada ou só queria avisar um servidor: a resposta já tinha chegado. */
export const wasInterrupted = (status: number | null, reason: string) => status !== null && status < 400 && /ERR_ABORTED|ERR_BLOCKED_BY_ORB|NS_BINDING_ABORTED|cancell?ed/i.test(reason)
export const hasFailed = (entry: NetworkDetail) => entry.error !== null || (entry.status ?? 0) >= 400

/** A página que fez a chamada, ou a própria página que ela abriria, não pode ser lida. */
export const isUnseen = (unseen: BrowserPort['unseen'], page: string, entry?: NetworkDetail): boolean =>
  unseen !== null && (unseen(page) || (entry !== undefined && /^document$/i.test(entry.type) && unseen(entry.url)))

/** CSS que para a página para uma comparação de telas e cobre o que muda sempre. */
export const STILL = '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; scroll-behavior: auto !important; }'

/** Tira a chamada mais antiga. A resposta da própria página fica: a análise de segurança lê os cabeçalhos dela. */
export function dropOldest(network: NetworkDetail[]): void {
  const page = network.findLastIndex(({ type }) => /^document$/i.test(type))
  network.splice(page === 0 ? 1 : 0, 1)
}

export function hostsOf(pageUrl: string, network: NetworkDetail[]): Set<string> {
  const urls = [pageUrl, ...network.filter((entry) => isData(entry.type)).map((entry) => entry.url)]
  return new Set(urls.filter((url) => /^https?:/i.test(url)).map((url) => new URL(url).host))
}
