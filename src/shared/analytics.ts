import RULES from './analytics-rules.ts?raw'
import { readHits, type TagHit } from './analytics-rules'
import { expandSteps, type Method } from './methods'
import type { FieldCheck } from './response'
import type { Step } from './steps'
import type { NetworkDetail } from './types'

/** Evento do Google Analytics que a página ou o aplicativo enviou. */
export interface TagEvent extends TagHit {
  id: number
  at: string
  /** Chamada que o levou, na aba Rede. Null em um aplicativo. */
  request: number | null
}

/** O que o passo de tag exige. */
export interface TagCheck {
  event: string
  params?: FieldCheck[]
}

/** Leitura dos eventos do aplicativo Android. */
export interface AppTagsState {
  on: boolean
  app: string
  events: TagEvent[]
}

export const NO_APP_TAGS: AppTagsState = { on: false, app: '', events: [] }

const MAX_EVENTS = 500

/** Eventos vistos por um navegador. Fica à parte da lista de rede, que esquece as chamadas antigas. */
export class TagLog {
  private events: TagEvent[] = []
  private next = 1

  /** Devolve true quando a chamada trouxe algum evento. */
  add({ id, url, requestBody, startedAt }: Pick<NetworkDetail, 'id' | 'url' | 'requestBody' | 'startedAt'>): boolean {
    const hits = readHits(url, requestBody)
    for (const hit of hits) this.events.push({ ...hit, id: this.next++, at: startedAt, request: id })
    this.events.splice(0, this.events.length - MAX_EVENTS)
    return hits.length > 0
  }

  list(since = 0): TagEvent[] {
    return this.events.filter(({ at }) => Date.parse(at) >= since)
  }

  clear(): void {
    this.events = []
  }
}

/** Fim de um trecho entre colchetes ou chaves, a partir da abertura. */
function closing(text: string, start: number): number {
  let depth = 0
  for (let at = start; at < text.length; at++) {
    if (/[[{]/.test(text[at]!)) depth++
    else if (/[\]}]/.test(text[at]!) && --depth === 0) return at
  }
  return text.length
}

/** Pares de um `Bundle[{nome(_curto)=valor, outro=valor}]`. Um valor pode ter vírgulas, e a lista de itens traz outros. */
function readBundle(text: string): { params: Record<string, string>; items: Record<string, string>[] } {
  const params: Record<string, string> = {}
  const items: Record<string, string>[] = []
  const key = /(?:^|, )([\w.-]+)(?:\([\w.-]+\))?=/y
  let at = 0
  while (at < text.length) {
    key.lastIndex = at
    const found = key.exec(text)
    if (!found) break
    const start = key.lastIndex
    let end = start
    if (/^(?:Bundle)?\[/.test(text.slice(start, start + 7))) end = closing(text, text.indexOf('[', start)) + 1
    else {
      const next = /, [\w.-]+(?:\([\w.-]+\))?=/.exec(text.slice(start))
      end = next ? start + next.index : text.length
    }
    const value = text.slice(start, end)
    if (found[1] === 'items') for (const [, inside] of value.matchAll(/Bundle\[\{(.*?)\}\]/gs)) items.push(readBundle(inside!).params)
    else params[found[1]!] = value
    at = end
  }
  return { params, items }
}

/** Nomes que o Firebase acrescenta sozinho e que não dizem nada sobre o tagueamento. */
const INNER = /^(ga_event_origin|firebase_event_origin|ga_screen_id|firebase_screen_id|ga_previous_id|firebase_previous_id|ga_event_id|_[a-z]{1,3})$/

/** Linhas `Logging event` do registro do Firebase Analytics, só dos processos do aplicativo. */
export function readAppTags(output: string, pids: ReadonlySet<string>): Omit<TagEvent, 'id'>[] {
  return output.split(/\r?\n/).flatMap((line) => {
    const [, seconds, pid, name, bundle] = /^\s*(\d+\.\d+)\s+(\d+)\s+\d+\s+\w\s+FA\s*:\s+Logging event[^:]*: (?:origin=[^,]*, ?name=)?([\w.-]+)(?:\([\w.-]+\))?, ?(?:params=)?Bundle\[\{(.*?)(?:\}\])?\s*$/.exec(line) ?? []
    if (!name || !pids.has(pid!)) return []
    const { params, items } = readBundle(bundle!)
    const shown = Object.fromEntries(Object.entries(params).filter(([key]) => !INNER.test(key)).map(([key, value]) => [key.replace(/^(ga|firebase)_(?=screen)/, ''), value]))
    return [{ name, property: '', host: '', params: shown, user: {}, items, consent: null, at: new Date(Number(seconds) * 1000).toISOString(), request: null }]
  })
}

/** Todos os valores de um evento, com o caminho que um passo de teste usa. */
export const tagFields = ({ params, items, user }: Pick<TagHit, 'params' | 'items' | 'user'>): FieldCheck[] => [
  ...Object.entries(params).map(([path, value]) => ({ path, value })),
  ...items.flatMap((item, index) => Object.entries(item).map(([name, value]) => ({ path: `items[${index}].${name}`, value }))),
  ...Object.entries(user).map(([name, value]) => ({ path: `user.${name}`, value })),
]

const line = (text: string) => text.replace(/\s+/g, ' ').replaceAll('`', "'")
/** Texto do bug de um evento errado, ou de um que não foi enviado. */
export function tagBugText(name: string, event: TagEvent | null, sent: string[]): string {
  return [
    '## Passos',
    '1. ',
    '',
    '## Resultado atual',
    ...(event
      ? [`O evento \`${name}\` foi enviado ao Google Analytics${event.property ? ` (${event.property})` : ''} com estes valores:`, '', ...tagFields(event).map(({ path, value }) => `- \`${path}\`: ${line(value) || '(vazio)'}`)]
      : [`O evento \`${name}\` não foi enviado ao Google Analytics.`, '', sent.length ? `Foram enviados: ${sent.map((item) => `\`${item}\``).join(', ')}.` : 'Nenhum evento foi enviado.']),
    '',
    '## Resultado esperado',
    '',
  ].join('\n')
}

export const usesTags = (steps: Step[], methods: Method[]): boolean =>
  expandSteps(
    steps.filter((step) => step.action !== 'usar' || methods.some(({ name }) => name === step.method)),
    methods,
  ).steps.some(({ action }) => action === 'ver-evento')

/** Arquivo da conferência de tags no código exportado. */
export const TAGS_FILE = 'eventos.ts'
export const TAGS_IMPORT = `from './${TAGS_FILE.replace('.ts', '')}'`

export const TAGS_CODE = `import { expect, type Page } from '@playwright/test'

${RULES.trim()}

// ---- Uso nos testes ----

const vistos = new WeakMap<Page, TagHit[]>()

/** Guarda os eventos que a página envia ao Google Analytics. Chame antes de abrir a primeira página. */
export function vigiarEventos(page: Page): void {
  const lista: TagHit[] = []
  vistos.set(page, lista)
  page.on('request', (pedido) => lista.push(...readHits(pedido.url(), pedido.postData())))
}

/** Espera o evento, que o Google Analytics pode enviar alguns segundos depois da ação. */
export async function verEvento(page: Page, evento: string, parametros: { path: string; value: string }[] = []): Promise<void> {
  const lista = vistos.get(page)
  if (!lista) throw new Error('Chame vigiarEventos(page) no começo do teste.')
  await expect.poll(() => tagProblem(lista, evento, parametros), { message: 'Evento do Google Analytics', timeout: 15_000 }).toBeNull()
}
`
