import { LoaderCircle, Square } from 'lucide-react'
import type { BatchProgress } from '../../shared/schedule'
import type { TestProgress } from '../../shared/types'
import { sentinel } from './bridge'

interface Props {
  progress: TestProgress[]
  batch: BatchProgress | null
  back: () => void
}

/** Acompanha, na aba Navegador, o teste que está usando o navegador embutido. */
export function WatchBar({ progress: [test], batch, back }: Props) {
  return (
    <div className="top-bar" role="status" aria-label="Teste em execução">
      <LoaderCircle size={14} className="spin" aria-hidden />
      <strong>{test ? test.name : 'Preparando o próximo teste'}</strong>
      {test && (
        <span className="hint">
          passo {test.step + 1} de {test.steps}
          {test.attempt > 1 && `, tentativa ${test.attempt} de ${test.attempts}`}
        </span>
      )}
      {batch && (
        <span className="hint">
          {batch.done} de {batch.total} testes concluídos
        </span>
      )}
      <div className="spacer" />
      <button disabled={!batch && !test} onClick={() => void (batch ? sentinel.stopTests() : sentinel.stopTest(test!.testId))}>
        <Square size={13} aria-hidden /> Interromper
      </button>
      <button onClick={back}>Voltar aos testes</button>
    </div>
  )
}
