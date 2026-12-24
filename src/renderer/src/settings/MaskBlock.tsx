import { useDeferredValue, useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import { maskBody, MASK } from '../../../shared/mask'
import { checkMaskFields, withMaskFields } from '../../../shared/mask-fields'
import { messageOf, sentinel } from '../bridge'
import { useUnsaved } from '../unsaved'
import { LinesField, linesOf, type BlockProps, type SearchItem } from './common'

/** Outros campos para mascarar. */
export const maskItems: SearchItem[] = [
  { id: 'campos-mascarados', label: 'Outros campos para mascarar', words: 'privacidade matrícula contrato esconder ocultar dado pessoal nomes de campo' },
  { id: 'experimentar-mascara', label: 'Experimentar o mascaramento', words: 'testar prévia resultado' },
]

const SAMPLE = '{"matricula": "20231234", "nome": "Ana"}'

/** Os nomes que servem já valem no resultado, mesmo com uma linha pela metade. */
const usable = (lines: string[]): string[] =>
  lines.filter((line) => {
    try {
      return checkMaskFields([line]).length > 0
    } catch {
      return false
    }
  })

export function MaskBlock({ settings: { maskFields, mask }, reload, notify }: BlockProps) {
  const help = useId()
  const saved = maskFields.join('\n')
  const [text, setText] = useState(saved)
  const [error, setError] = useState('')
  const [sample, setSample] = useState(SAMPLE)
  const changed = text !== saved
  useUnsaved('os campos mascarados', changed)
  // Um perfil importado pode acrescentar campos.
  useEffect(() => setText(saved), [saved])
  const [shownText, shownSample] = [useDeferredValue(text), useDeferredValue(sample)]
  // A mesma função do pedido à IA e da exportação, com o que está escrito aqui.
  const result = useMemo(() => withMaskFields(usable(linesOf(shownText)), () => maskBody(shownSample) ?? ''), [shownText, shownSample])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      const next = checkMaskFields(linesOf(text))
      await sentinel.setSettings({ maskFields: next })
      setText(next.join('\n'))
      setError('')
      await reload()
      notify({ kind: 'ok', text: 'Campos salvos. Valem para os próximos envios e exportações.' })
    } catch (reason) {
      setError(messageOf(reason))
      document.getElementById('campos-mascarados')?.focus()
    }
  }
  return (
    <>
      <h3>Outros campos para mascarar</h3>
      {!mask && <p className="warning-text">O mascaramento está desligado, e estes campos também não são cobertos.</p>}
      <form className="mask-form" aria-label="Outros campos para mascarar" noValidate onSubmit={(event) => void submit(event)}>
        <LinesField
          id="campos-mascarados"
          label="Nomes de campo, um por linha"
          value={text}
          change={(value) => {
            setText(value)
            setError('')
          }}
          placeholder={'matrícula\nnúmero do contrato'}
          error={error}
          hint="Maiúsculas, acentos, traços e espaços não fazem diferença: matrícula cobre matricula, MATRICULA e numero_matricula."
        />
        <div className="field">
          <label>
            Experimentar
            <textarea id="experimentar-mascara" rows={3} spellCheck={false} value={sample} aria-describedby={`${help}-nota`} onChange={({ target }) => setSample(target.value)} />
          </label>
          <p className="hint" id={`${help}-nota`}>
            Nada escrito aqui é guardado nem enviado.
          </p>
        </div>
        <div className="field" role="group" aria-labelledby={`${help}-resultado`}>
          <span id={`${help}-resultado`}>Resultado</span>
          {!sample.trim() ? (
            <p className="hint">Cole um trecho de resposta ou formulário para ver o que seria coberto.</p>
          ) : (
            <>
              <pre className="mask-result" tabIndex={0} aria-label="Resultado">
                {result.split(MASK).map((part, index) => (
                  <span key={index}>
                    {index > 0 && <mark>{MASK}</mark>}
                    {part}
                  </span>
                ))}
              </pre>
              {!result.includes(MASK) && <p className="hint">Nenhum valor foi mascarado neste texto.</p>}
            </>
          )}
        </div>
        <button className="primary" disabled={!changed}>
          Salvar campos
        </button>
      </form>
    </>
  )
}
