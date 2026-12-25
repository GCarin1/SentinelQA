import { Check, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { CAUSE_LABEL, CAUSE_NEXT, CAUSES, CERTAINTY_LABEL, type Cause } from '../../shared/failure'
import type { TestCase, TestRun } from '../../shared/steps'
import { taskAi } from '../../shared/task-models'
import type { AiChoice, Settings } from '../../shared/types'
import { AiSelect } from './AiSelect'
import { sentinel } from './bridge'

interface Props {
  id: number
  run: TestRun
  settings: Settings
  busy: boolean
  replace: (test: TestCase) => void
  fail: (error: unknown) => void
}

/** De onde veio a falha: a IA sugere e a pessoa decide. */
export function FailureCause({ id, run, settings, busy, replace, fail }: Props) {
  const [asking, setAsking] = useState(false)
  /** IA trocada só para esta explicação. */
  const [ai, setAi] = useState<AiChoice | null>(null)
  const { explained, cause } = run
  const explain = () => {
    setAsking(true)
    sentinel
      .explainFailure(id, ai ?? undefined)
      .then(replace)
      .catch(fail)
      .finally(() => setAsking(false))
  }
  const decide = (next: Cause) => void sentinel.setCause(id, run.startedAt, next).then(replace).catch(fail)
  return (
    <section className="cause" aria-label="De onde veio a falha">
      <h3>De onde veio a falha</h3>
      {explained && (
        <div className="cause-hint" role="status">
          <p>
            <Sparkles size={14} aria-hidden /> <strong>{CAUSE_LABEL[explained.cause]}</strong>, {CERTAINTY_LABEL[explained.certainty]}
          </p>
          <p>{explained.why}</p>
          {explained.signs.length > 0 && (
            <ul>
              {explained.signs.map((sign, index) => (
                <li key={index}>{sign}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="row wrap" role="group" aria-label="Sua decisão">
        {CAUSES.map((item) => (
          <button key={item} aria-pressed={cause === item} disabled={busy} onClick={() => decide(item)}>
            {cause === item && <Check size={14} aria-hidden />} {CAUSE_LABEL[item]}
          </button>
        ))}
      </div>
      <p className="hint">{cause ? `Decidido por você. ${CAUSE_NEXT[cause]}` : explained ? 'A IA pode errar. Escolha a causa para confirmar ou corrigir.' : 'Escolha a causa ou peça uma sugestão à IA, que lê os passos, as chamadas, os erros e o histórico desta falha.'}</p>
      <div className="row wrap">
        <button disabled={busy || asking} onClick={explain}>
          <Sparkles size={14} className={asking ? 'pulse' : undefined} aria-hidden /> {asking ? 'Lendo a falha' : explained ? 'Explicar de novo' : 'Explicar com IA'}
        </button>
        {asking ? (
          <button className="link" onClick={() => void sentinel.stopExplaining(id)}>
            Interromper
          </button>
        ) : (
          <AiSelect label="IA que explica" value={ai ?? taskAi(settings, 'corrigir')} ideOnly={settings.ideOnly} onChange={setAi} />
        )}
      </div>
    </section>
  )
}
