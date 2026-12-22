import { ChevronRight } from 'lucide-react'
import { BROWSER_LABEL } from '../../shared/browsers'
import { isUnstable, resultChanges, type PastRun } from '../../shared/history'
import { StatusIcon } from './ui/Badge'

/** Últimas execuções, da mais nova para a mais antiga. */
export function TestHistory({ runs }: { runs: PastRun[] }) {
  if (runs.length === 0) return null
  const passed = runs.filter(({ ok }) => ok).length
  return (
    <details className="test-history" open={isUnstable(runs)}>
      <summary>
        <ChevronRight size={14} aria-hidden />
        <span>
          Últimas execuções: {passed} de {runs.length} {passed === 1 ? 'passou' : 'passaram'}
        </span>
      </summary>
      {isUnstable(runs) && (
        <p className="hint">
          Teste instável: o resultado mudou {resultChanges(runs)} vezes no mesmo navegador e ambiente. Procure dados que mudam
          entre execuções ou um defeito que só aparece às vezes.
        </p>
      )}
      <ul>
        {runs.map((run) => (
          <li key={run.startedAt}>
            <span>
              <StatusIcon tone={run.ok ? 'ok' : 'erro'} /> {run.ok ? 'Passou' : 'Falhou'}
            </span>
            <span className="hint">
              {new Date(run.startedAt).toLocaleString('pt-BR')}, {BROWSER_LABEL[run.browser]}
              {run.environment && `, ${run.environment}`}, {(run.durationMs / 1000).toFixed(1).replace('.', ',')} s
            </span>
            {run.message && <span className="error-text">{run.message}</span>}
          </li>
        ))}
      </ul>
    </details>
  )
}
