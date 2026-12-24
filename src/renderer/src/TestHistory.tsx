import { ChevronRight } from 'lucide-react'
import { placeOf } from '../../shared/browsers'
import { NETWORK_PHRASE } from '../../shared/condition'
import { attemptsText, isUnstable, passedOnRetry, resultChanges, seconds, type PastRun } from '../../shared/history'
import { StatusIcon } from './ui/Badge'

/** Últimas execuções, da mais nova para a mais antiga. */
export function TestHistory({ runs }: { runs: PastRun[] }) {
  if (runs.length === 0) return null
  const changes = resultChanges(runs)
  const retried = runs.filter(passedOnRetry).length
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
          Teste instável:{' '}
          {[
            changes > 1 && `o resultado mudou ${changes} vezes no mesmo ambiente e navegador ou aparelho`,
            retried > 0 && `passou só na repetição em ${retried} ${retried === 1 ? 'execução' : 'execuções'}`,
          ]
            .filter(Boolean)
            .join(' e ')}
          . Procure dados que mudam entre execuções ou um defeito que só aparece às vezes.
        </p>
      )}
      <ul>
        {runs.map((run) => (
          <li key={run.startedAt}>
            <span>
              <StatusIcon tone={passedOnRetry(run) ? 'aviso' : run.ok ? 'ok' : 'erro'} /> {attemptsText(run) || (run.ok ? 'Passou' : 'Falhou')}
            </span>
            <span className="hint">
              {new Date(run.startedAt).toLocaleString('pt-BR')}, {placeOf(run)}
              {run.network && ` ${NETWORK_PHRASE[run.network]}`}
              {run.environment && `, ${run.environment}`}, {seconds(run.durationMs)}
            </span>
            {run.message && <span className="error-text">{run.message}</span>}
          </li>
        ))}
      </ul>
    </details>
  )
}
