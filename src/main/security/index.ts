import type { NetworkDetail } from '../../shared/types'
import { findSecurity, pageResponse, READ_PAGE, safeUrl, siteUrls, type PageCookie, type PageState, type SecurityFinding, type SecurityLevel } from '../../shared/security-rules'
import type { SecurityReport } from '../../shared/security'
import { declaredScript, findLibraries, type Declared, type PageScript } from './libraries'
import { within } from './limit'

/** O que cada navegador entrega para a análise. Tudo já foi recebido: nada é pedido de novo. */
export interface SecuritySource {
  evaluate<T>(expression: string): Promise<T>
  network: NetworkDetail[]
  cookies(url: string): Promise<PageCookie[]>
  /** Texto de um script que a página recebeu, ou null se o navegador já o descartou. */
  script(entry: NetworkDetail): Promise<string | null>
}

const MAX_SCRIPTS = 60
const ORDER: SecurityLevel[] = ['critico', 'serio', 'moderado', 'leve']

export async function analyze({ evaluate, network, cookies, script }: SecuritySource): Promise<SecurityReport> {
  const { loaded, inline, ...state } = await evaluate<PageState & { loaded: string; inline: string[] }>(
    `(() => { const page = ${READ_PAGE}; const inline = [...document.scripts].filter((item) => !item.src && !/json|template/i.test(item.type)).slice(0, 50).map((item) => item.textContent.slice(0, 200000)); return { ...page, inline } })()`,
  )
  const responses = network.map((entry) => ({
    entry,
    url: entry.url,
    method: entry.method,
    type: entry.type,
    status: entry.status,
    // Uma resposta simulada pelo teste não diz nada sobre o site.
    headers: entry.simulated ? {} : entry.responseHeaders,
    body: entry.simulated ? null : entry.responseBody,
  }))
  const first = pageResponse(responses, loaded)
  // Só o que veio com esta página: as anteriores já não estão abertas.
  const current = first ? responses.slice(responses.indexOf(first)).filter(({ entry }) => !entry.simulated) : []
  if (first?.entry.simulated) throw new Error('A resposta desta página é simulada. Desligue a simulação e analise de novo.')
  const kept = (await Promise.all(siteUrls(state.url, current).map((url) => cookies(url)))).flat()
  const unique = [...new Map(kept.map((cookie) => [JSON.stringify(cookie), cookie])).values()]
  const findings = within(4000, () => findSecurity({ ...state, responses: current, cookies: unique }, loaded))
  if (!findings) throw new Error('A análise demorou demais nesta página e foi interrompida.')
  const files = current.filter(({ type, status }) => /^script$/i.test(type) && status !== null && status < 400).slice(0, MAX_SCRIPTS)
  const scripts: PageScript[] = await Promise.all(files.map(async ({ entry, url }) => ({ url, content: await script(entry).catch(() => null) })))
  const declared = await evaluate<Declared[]>(await declaredScript())
  const { date, findings: libraries } = await findLibraries([...scripts, ...inline.map((content) => ({ url: '', content }))], declared)
  const all: SecurityFinding[] = [...findings, ...libraries].sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level))
  return { url: safeUrl(state.url), base: date, findings: all }
}
