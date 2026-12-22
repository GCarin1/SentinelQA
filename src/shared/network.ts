import { isSecretName, type Examples } from './data'
import { maskBody, maskHeaders, maskText } from './mask'
import { METHODS, type LeafStep, type TestCase } from './steps'
import type { ConsoleEntry, NetworkDetail, NetworkEntry } from './types'

export const STATUS_FILTERS = {
  '': 'Todos os status',
  falha: 'Com falha',
  '2': '2xx, sucesso',
  '3': '3xx, redirecionamento',
  '4': '4xx, erro do pedido',
  '5': '5xx, erro do servidor',
  sem: 'Sem resposta',
} as const
export type StatusFilter = keyof typeof STATUS_FILTERS

export interface NetworkFilter {
  /** Só chamadas de dados: sem páginas, imagens, estilos, fontes e scripts. */
  api: boolean
  method: string
  status: StatusFilter
  host: string
  /** Duração mínima em ms. Zero mostra todas. */
  slow: number
}

export const NO_FILTER: NetworkFilter = { api: false, method: '', status: '', host: '', slow: 0 }

/** Um envio de formulário também é uma chamada de dados, mesmo quando troca de página. */
export const isApi = ({ type, method }: Pick<NetworkEntry, 'type' | 'method'>): boolean =>
  /^(xhr|fetch|eventsource)$/i.test(type) || (/^document$/i.test(type) && method !== 'GET')

export const failed = ({ error, status }: Pick<NetworkEntry, 'error' | 'status'>): boolean => error !== null || (status ?? 0) >= 400

export const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

export const hostOf = (url: string): string => (URL.canParse(url) ? new URL(url).host : '')

export function matchesFilter(entry: NetworkEntry, filter: NetworkFilter, search = ''): boolean {
  const { status, durationMs } = entry
  if (filter.api && !isApi(entry)) return false
  if (filter.method && entry.method !== filter.method) return false
  if (filter.host && hostOf(entry.url) !== filter.host) return false
  if (filter.slow && (durationMs ?? 0) < filter.slow) return false
  if (filter.status === 'falha' && !failed(entry)) return false
  // Uma chamada em andamento ainda pode responder.
  if (filter.status === 'sem' && (status !== null || entry.error === null)) return false
  if (/^\d$/.test(filter.status) && String(status ?? '')[0] !== filter.status) return false
  return plain(entry.url).includes(plain(search.trim()))
}

export type ConsoleFilter = '' | ConsoleEntry['level']

export const matchesLog = ({ level, text, source }: ConsoleEntry, filter: ConsoleFilter, search: string): boolean =>
  (!filter || level === filter) && plain(`${text} ${source}`).includes(plain(search.trim()))

/** Requisição sem senhas, tokens e dados pessoais. */
export const maskRequest = (request: NetworkDetail): NetworkDetail => ({
  ...request,
  url: maskText(request.url),
  error: request.error && maskText(request.error),
  requestHeaders: maskHeaders(request.requestHeaders),
  requestBody: maskBody(request.requestBody),
  responseHeaders: maskHeaders(request.responseHeaders),
  responseBody: maskBody(request.responseBody),
})

/** Comando para o terminal, que o Postman e o Insomnia também importam. */
export function toCurl({ method, url, requestHeaders, requestBody }: NetworkDetail): string {
  const quote = (text: string) => `'${text.replaceAll("'", "'\\''")}'`
  const headers = Object.entries(requestHeaders).filter(([name]) => !/^(:|content-length$|host$)/i.test(name))
  return [
    `curl -X ${method} ${quote(url)}`,
    ...headers.map(([name, value]) => `-H ${quote(`${name}: ${value}`)}`),
    ...(requestBody ? [`--data-raw ${quote(requestBody)}`] : []),
  ].join(' \\\n  ')
}

/** Registro no formato HAR 1.2, que o DevTools e outras ferramentas abrem. */
export function toHar(entries: NetworkDetail[], version: string): string {
  const pairs = (map: Record<string, string>) => Object.entries(map).map(([name, value]) => ({ name, value }))
  const type = (headers: Record<string, string>) => Object.entries(headers).find(([name]) => /^content-type$/i.test(name))?.[1] ?? ''
  const size = (text: string | null) => new TextEncoder().encode(text ?? '').length
  return JSON.stringify(
    {
      log: {
        version: '1.2',
        creator: { name: 'SentinelQA', version },
        entries: entries.map((entry) => {
          const time = entry.durationMs ?? 0
          return {
            startedDateTime: entry.startedAt,
            time,
            request: {
              method: entry.method,
              url: entry.url,
              httpVersion: 'HTTP/1.1',
              cookies: [],
              headers: pairs(entry.requestHeaders),
              queryString: URL.canParse(entry.url) ? [...new URL(entry.url).searchParams].map(([name, value]) => ({ name, value })) : [],
              ...(entry.requestBody === null ? {} : { postData: { mimeType: type(entry.requestHeaders), text: entry.requestBody } }),
              headersSize: -1,
              bodySize: size(entry.requestBody),
            },
            response: {
              status: entry.status ?? 0,
              statusText: entry.statusText,
              httpVersion: 'HTTP/1.1',
              cookies: [],
              headers: pairs(entry.responseHeaders),
              content: { size: size(entry.responseBody), mimeType: type(entry.responseHeaders), text: entry.responseBody ?? '' },
              redirectURL: '',
              headersSize: -1,
              bodySize: -1,
            },
            cache: {},
            timings: { send: 0, wait: time, receive: 0 },
            ...(entry.error ? { comment: entry.error } : {}),
          }
        }),
      },
    },
    null,
    2,
  )
}

/** O navegador escreve estes sozinho. Repetidos no teste, só atrapalham. */
const AUTOMATIC =
  /^(:.*|sec-.*|if-.*|user-agent|referer|origin|cookie|host|connection|content-length|accept|accept-encoding|accept-language|cache-control|pragma|upgrade-insecure-requests|priority|dnt|purpose|x-requested-with)$/i

/**
 * Teste de API que repete a requisição e confere o status. As senhas do endereço e do corpo viram colunas da tabela de
 * exemplos, para não aparecerem no Gherkin nem nas exportações.
 */
export function requestToTest(request: NetworkDetail, maxBody: number): Pick<TestCase, 'feature' | 'name' | 'steps' | 'examples' | 'viewport'> {
  const { method, status, requestBody } = request
  if (!(METHODS as readonly string[]).includes(method)) throw new Error(`Uma requisição ${method} não vira teste.`)
  if (status === null) throw new Error('Esta requisição não teve resposta, então não há o que o teste conferir.')
  if (request.simulated) throw new Error('Esta resposta foi simulada. Encerre a simulação e repita a chamada para criar o teste.')
  if (requestBody && requestBody.length >= maxBody) throw new Error('O corpo desta requisição é grande demais para um teste.')

  const columns: string[] = []
  const row: string[] = []
  const hide = (name: string, value: string): string => {
    const known = row.indexOf(value)
    if (known >= 0) return `<${columns[known]}>`
    const base = name.replace(/[<>|"\n]/g, '').trim()
    let label = base
    for (let n = 2; columns.includes(label); n++) label = `${base} ${n}`
    columns.push(label)
    row.push(value)
    return `<${label}>`
  }

  const target = new URL(request.url)
  const query = target.search
    .slice(1)
    .split('&')
    .map((pair) => {
      const [name = '', ...rest] = pair.split('=')
      const value = rest.join('=')
      return value && isSecretName(decode(name)) ? `${name}=${hide(decode(name), value)}` : pair
    })
    .join('&')
  const url = `${target.origin}${target.pathname}${query && `?${query}`}`

  const headers = Object.fromEntries(Object.entries(request.requestHeaders).filter(([name, value]) => !AUTOMATIC.test(name) && !(/^content-type$/i.test(name) && /^application\/json\b/i.test(value))))
  const body = requestBody ? hideInBody(requestBody, hide) : undefined
  const step: LeafStep = { action: 'requisicao', method, url, status, ...(Object.keys(headers).length ? { headers } : {}), ...(body ? { body } : {}) }
  const examples: Examples | null = columns.length ? { columns, rows: [row] } : null
  return { feature: 'API', name: `${method} ${target.pathname} retorna ${status}`, steps: [step], examples, viewport: null }
}

function hideInBody(body: string, hide: (name: string, value: string) => string): string {
  const walk = (value: unknown, key = ''): unknown => {
    if (typeof value === 'string' && value && isSecretName(key)) return hide(key, value)
    // Um número continua sem aspas depois que o valor entra no lugar do nome.
    if (typeof value === 'number' && isSecretName(key)) return `\u0001${hide(key, String(value))}\u0001`
    if (Array.isArray(value)) return value.map((item) => walk(item, key))
    if (typeof value === 'object' && value !== null) return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, walk(item, name)]))
    return value
  }
  try {
    const parsed: unknown = JSON.parse(body)
    const next = JSON.stringify(walk(parsed)).replace(/"\\u0001(<[^"]+>)\\u0001"/g, '$1')
    // Sem nada a esconder, o corpo fica como a página enviou.
    return next === JSON.stringify(parsed) ? body : next
  } catch {
    if (/^[^=&\s]+=[^&]*(&[^=&\s]+=[^&]*)*$/.test(body)) {
      return body
        .split('&')
        .map((pair) => {
          const at = pair.indexOf('=')
          const name = decode(pair.slice(0, at))
          return pair.slice(at + 1) && isSecretName(name) ? `${pair.slice(0, at)}=${hide(name, pair.slice(at + 1))}` : pair
        })
        .join('&')
    }
    // Um formato que não dá para separar em campos não pode esconder a senha.
    if (maskBody(body) !== body) throw new Error('O corpo desta requisição tem dados sigilosos em um formato que o teste não sabe proteger. Crie o teste em Editar passos.')
    return body
  }
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text.replaceAll('+', ' '))
  } catch {
    return text
  }
}
