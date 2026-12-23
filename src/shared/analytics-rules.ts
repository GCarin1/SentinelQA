// Leitura dos eventos do Google Analytics 4. Sem importar nada: este arquivo também vai inteiro para o código exportado.

export interface TagHit {
  name: string
  /** ID de medição, como G-ABC123. Vazio em um aplicativo. */
  property: string
  /** Servidor que recebeu: o do Google ou o servidor de tags próprio. */
  host: string
  params: Record<string, string>
  user: Record<string, string>
  items: Record<string, string>[]
  /** Consentimento que foi junto. Null quando o site não o informa. */
  consent: { ads: boolean | null; analytics: boolean | null } | null
}

const PARAMS: Record<string, string> = { dl: 'page_location', dt: 'page_title', dr: 'page_referrer', cu: 'currency', ul: 'language', sr: 'screen_resolution', uid: 'user_id', _et: 'engagement_time_msec' }
const ITEM: Record<string, string> = {
  id: 'item_id', nm: 'item_name', br: 'item_brand', ca: 'item_category', c2: 'item_category2', c3: 'item_category3', c4: 'item_category4', c5: 'item_category5',
  va: 'item_variant', li: 'item_list_id', ln: 'item_list_name', lp: 'index', lo: 'location_id', cp: 'coupon', ds: 'discount', af: 'affiliation', pr: 'price', qt: 'quantity',
  pi: 'promotion_id', pn: 'promotion_name', cn: 'creative_name', cs: 'creative_slot',
}

function readItem(text: string): Record<string, string> {
  const item: Record<string, string> = {}
  const named: Record<string, string> = {}
  for (const part of text.split('~')) {
    const [code, value] = [part.slice(0, 2), part.slice(2)]
    // Um parâmetro próprio vem em duas partes: k0 traz o nome, e v0, o valor.
    if (/^k\d$/.test(code)) named[code[1]!] = value
    else if (/^v\d$/.test(code)) item[named[code[1]!] ?? code] = value
    else if (code) item[ITEM[code] ?? code] = value
  }
  return item
}

function consentOf(code: string | null): TagHit['consent'] {
  const [, ads, analytics] = /^G1([01-])([01-])/.exec(code ?? '') ?? []
  const read = (mark: string | undefined) => (mark === '1' ? true : mark === '0' ? false : null)
  return ads === undefined ? null : { ads: read(ads), analytics: read(analytics) }
}

/** Eventos de um envio do GA4, um por linha do corpo quando eles vêm juntos. Lista vazia para qualquer outra chamada. */
export function readHits(address: string, body: string | null): TagHit[] {
  if (!URL.canParse(address)) return []
  const url = new URL(address)
  const common = url.searchParams
  if (common.get('v') !== '2' || !/^G-[A-Z0-9]+$/i.test(common.get('tid') ?? '')) return []
  const lines = (body ?? '').split(/\r?\n/).filter((line) => /(^|&)en=/.test(line))
  if (!lines.length && !common.has('en')) return []
  return (lines.length ? lines : ['']).map((line) => {
    const own = new URLSearchParams(line)
    const all = new Map([...common, ...own])
    const hit: TagHit = { name: all.get('en') ?? '', property: all.get('tid')!, host: url.host, params: {}, user: {}, items: [], consent: consentOf(all.get('gcs') ?? null) }
    const items: [number, Record<string, string>][] = []
    for (const [key, value] of all) {
      const param = /^epn?\.(.+)$/s.exec(key)?.[1] ?? (Object.hasOwn(PARAMS, key) ? PARAMS[key] : undefined)
      const user = /^upn?\.(.+)$/s.exec(key)?.[1]
      const item = /^pr(\d+)$/.exec(key)?.[1]
      if (param) hit.params[param] = value
      else if (user) hit.user[user] = value
      else if (item) items.push([Number(item), readItem(value)])
    }
    hit.items = items.sort(([a], [b]) => a - b).map(([, item]) => item)
    return hit
  })
}

/** Valor de um caminho: `currency`, `items[0].item_name` ou `user.plano`. */
export function tagValue({ params, items, user }: Pick<TagHit, 'params' | 'items' | 'user'>, path: string): string | undefined {
  const [, index, inside] = /^items\[(\d+)\]\.(.+)$/.exec(path) ?? []
  const from = index !== undefined ? items[Number(index)] : path.startsWith('user.') ? user : params
  const key = inside ?? path.replace(/^user\./, '')
  return from && Object.hasOwn(from, key) ? from[key] : undefined
}

/** 90, 90.0 e 90.00 são o mesmo valor. Um asterisco aceita qualquer um. */
function sameValue(found: string, expected: string): boolean {
  if (expected === '*' || found === expected) return true
  const number = /^-?\d{1,15}(\.\d+)?$/
  return number.test(found) && number.test(expected) && Number(found) === Number(expected)
}

/** Motivo de nenhum evento enviado servir, ou null quando algum serve. */
export function tagProblem(hits: Pick<TagHit, 'name' | 'params' | 'items' | 'user'>[], name: string, params: { path: string; value: string }[]): string | null {
  const same = hits.filter((hit) => hit.name === name)
  if (!same.length) {
    const others = [...new Set(hits.map((hit) => hit.name))]
    return `O evento "${name}" não foi enviado. ${others.length ? `Foram enviados: ${others.slice(0, 15).join(', ')}.` : 'Nenhum evento foi enviado.'}`
  }
  const wrong = same.map((hit) =>
    params.flatMap(({ path, value }) => {
      const found = tagValue(hit, path)
      if (found === undefined) return [`sem ${path}`]
      return sameValue(found, value) ? [] : [`com ${path} "${found.slice(0, 200)}", e o esperado era "${value}"`]
    }),
  )
  if (wrong.some((list) => !list.length)) return null
  const closest = wrong.reduce((best, list) => (list.length <= best.length ? list : best))
  return `O evento "${name}" foi enviado ${closest.join('; ')}.`
}
