import { useEffect, useState } from 'react'
import { CONNECTOR_NAME, needsKey, type ConnectorId } from '../../shared/connectors'
import type { AiChoice, ConnectorStatus, Settings } from '../../shared/types'
import { sentinel } from './bridge'

/** Verificar as conexões abre programas, então o resultado serve a todas as telas até a próxima verificação. */
let known: Promise<ConnectorStatus[]> | null = null

export function checkConnectors(): Promise<ConnectorStatus[]> {
  const checking = sentinel.connectors()
  known = checking
  checking.catch(() => known === checking && (known = null))
  return checking
}

/** Uma conta de assinatura tem um modelo padrão. As outras exigem a escolha. */
const hasDefault = (id: ConnectorId) => id === 'claude' || id === 'cursor'

export const usualAi = ({ connector, models }: Settings): AiChoice => ({ connector, model: models[connector] })

export function aiName({ connector, model }: { connector: ConnectorId | 'ide'; model: string }): string {
  return model ? `${CONNECTOR_NAME[connector]}, ${model}` : CONNECTOR_NAME[connector]
}

interface Props {
  label: string
  value: AiChoice
  onChange: (choice: AiChoice) => void
}

/** Escolhe entre as conexões prontas e os modelos de cada uma. */
export function AiSelect({ label, value, onChange }: Props) {
  const [found, setFound] = useState<ConnectorStatus[] | null>(null)
  useEffect(() => {
    let gone = false
    void (known ?? checkConnectors()).then(
      (list) => gone || setFound(list),
      () => gone || setFound([]),
    )
    return () => void (gone = true)
  }, [])

  const ready = (found ?? []).filter(({ state }) => state === 'pronto')
  const key = (connector: ConnectorId, model: string) => `${connector} ${model}`
  const listed = ready.some(
    ({ id, models }) => id === value.connector && ((!value.model && hasDefault(id)) || models.some((model) => model.id === value.model)),
  )
  return (
    <>
      <label>
        {label}
        <select
          aria-label={label}
          value={key(value.connector, value.model)}
          onChange={({ target }) => {
            const [connector, ...model] = target.value.split(' ')
            onChange({ connector: connector as ConnectorId, model: model.join(' ') })
          }}
        >
          {!listed && (
            <option value={key(value.connector, value.model)}>
              {aiName(value)}
              {found && !ready.some(({ id }) => id === value.connector) && ', não conectada'}
            </option>
          )}
          {ready.map(({ id, models }) => (
            <optgroup key={id} label={needsKey(id) ? `${CONNECTOR_NAME[id]}, chave de API` : CONNECTOR_NAME[id]}>
              {hasDefault(id) && <option value={key(id, '')}>{CONNECTOR_NAME[id]}, padrão da conta</option>}
              {models.map((model) => (
                <option key={model.id} value={key(id, model.id)}>
                  {CONNECTOR_NAME[id]}, {model.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {!found && <p className="hint">Procurando as IAs conectadas.</p>}
      {found && ready.length < 2 && <p className="hint">Outras IAs aparecem aqui depois de conectadas em Configurações.</p>}
    </>
  )
}
