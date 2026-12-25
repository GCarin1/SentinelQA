/** O que um passo mede na abertura da página. */
export const TIME_METRICS = ['conteudo', 'carregamento', 'servidor'] as const
export type TimeMetric = (typeof TIME_METRICS)[number]

export const TIME_LABEL: Record<TimeMetric, string> = {
  conteudo: 'O conteúdo principal aparece',
  carregamento: 'A página termina de carregar',
  servidor: 'O servidor responde',
}

export interface PageTime {
  metric: TimeMetric
  /** Limite em segundos. */
  limit: number
}

export const DEFAULT_TIME: PageTime = { metric: 'conteudo', limit: 2.5 }
export const MAX_PAGE_SECONDS = 60

/** Uma medida feita em uma execução. */
export interface MeasuredTime extends PageTime {
  /** Caminho da página, sem servidor nem parâmetros. */
  page: string
  ms: number
}

export const secondsText = (ms: number): string => `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} s`
export const isSlow = ({ ms, limit }: Pick<MeasuredTime, 'ms' | 'limit'>): boolean => ms > limit * 1000
export const describeTime = ({ metric, limit }: PageTime): string => `${TIME_LABEL[metric][0]!.toLowerCase()}${TIME_LABEL[metric].slice(1)} em até ${secondsText(limit * 1000)}`

/**
 * Milissegundos desde que a página começou a abrir. Null enquanto ela carrega, e -1 quando o navegador não mede.
 * O navegador para de procurar o conteúdo principal no primeiro clique, então medir depois dá o mesmo valor.
 */
export const measureTime = (metric: string): string => `(async () => {
  const metric = ${metric}
  const [visit] = performance.getEntriesByType('navigation')
  if (!visit || document.readyState !== 'complete' || !visit.loadEventEnd) return null
  if (metric === 'servidor') return visit.responseStart
  if (metric === 'carregamento') return visit.loadEventEnd
  const paints = await new Promise((done) => {
    setTimeout(() => done([]), 500)
    try {
      const watch = new PerformanceObserver((list) => { watch.disconnect(); done(list.getEntries()) })
      watch.observe({ type: 'largest-contentful-paint', buffered: true })
    } catch {}
  })
  const paint = paints[paints.length - 1] || performance.getEntriesByName('first-contentful-paint')[0]
  return paint ? paint.startTime : -1
})()`

/** As medidas da mesma página, da mais antiga para a mais nova. */
export interface TimeHistory {
  metric: TimeMetric
  page: string
  runs: { startedAt: string; ms: number; limit: number }[]
}

/** Junta as medidas das execuções, que vêm da mais nova para a mais antiga. */
export function timeHistory(runs: { startedAt: string; times?: MeasuredTime[] }[]): TimeHistory[] {
  const found = new Map<string, TimeHistory>()
  for (const { startedAt, times = [] } of runs)
    for (const { metric, page, ms, limit } of times) {
      const key = `${metric} ${page}`
      const item = found.get(key) ?? { metric, page, runs: [] }
      found.set(key, item)
      // Com exemplos ou o passo repetido, vale a medida mais lenta da execução.
      const same = item.runs.find((run) => run.startedAt === startedAt)
      if (!same) item.runs.unshift({ startedAt, ms, limit })
      else if (ms > same.ms) Object.assign(same, { ms, limit })
    }
  return [...found.values()]
}
