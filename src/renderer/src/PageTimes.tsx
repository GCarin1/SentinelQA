import type { PastRun } from '../../shared/history'
import { isSlow, secondsText, TIME_LABEL, timeHistory } from '../../shared/page-time'
import { StatusIcon } from './ui/Badge'

/** Tempo de cada página nas últimas execuções, da mais antiga para a mais nova, com o limite marcado. */
export function PageTimes({ runs }: { runs: PastRun[] }) {
  const pages = timeHistory(runs)
  if (!pages.length) return null
  return (
    <section className="page-times" aria-label="Tempo das páginas">
      <h3>Tempo das páginas</h3>
      {pages.map(({ metric, page, runs: times }) => {
        const last = times.at(-1)!
        const top = Math.max(...times.map(({ ms, limit }) => Math.max(ms, limit * 1000))) * 1.1
        return (
          <div key={`${metric} ${page}`} className="page-time">
            <div>
              <p>
                {TIME_LABEL[metric]} em <code>{page}</code>
              </p>
              <p className="hint">
                <StatusIcon tone={isSlow(last) ? 'erro' : 'ok'} /> {secondsText(last.ms)}, com limite de {secondsText(last.limit * 1000)}
              </p>
            </div>
            <ol>
              {times.map((time) => {
                const text = `${new Date(time.startedAt).toLocaleString('pt-BR')}: ${secondsText(time.ms)}${isSlow(time) ? ', acima do limite' : ''}`
                return (
                  <li key={time.startedAt} title={text} aria-label={text}>
                    <i className={isSlow(time) ? 'slow' : undefined} style={{ height: `${(time.ms / top) * 100}%` }} />
                    <b style={{ bottom: `${((time.limit * 1000) / top) * 100}%` }} />
                  </li>
                )
              })}
            </ol>
          </div>
        )
      })}
    </section>
  )
}
