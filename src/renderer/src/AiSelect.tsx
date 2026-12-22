import { useEffect, useState } from 'react'
import { CONNECTOR_NAME, needsKey, type ConnectorId } from '../../shared/connectors'
import { IDE_CLIENTS, ideName } from '../../shared/ide'
import { usualAi, type AiChoice, type ConnectorStatus, type ModelOption } from '../../shared/types'
import { sentinel } from './bridge'
import { IdeModelForm } from './IdeModelForm'
import { useIde } from './ideState'

export { usualAi }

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

export function aiName({ connector, model }: AiChoice): string {
  if (connector === 'ide') return model ? `${ideName(model)}, na IDE` : 'Agente da IDE'
  return model ? `${CONNECTOR_NAME[connector]}, ${model}` : CONNECTOR_NAME[connector]
}

const PLACE: Partial<Record<ConnectorId, string>> = {
  claude: 'no terminal',
  cursor: 'no terminal',
  anthropic: 'chave de API',
  openai: 'chave de API',
}
const placeOf = (id: ConnectorId) => [CONNECTOR_NAME[id], PLACE[id]].filter(Boolean).join(', ')

const WHY_NOT: Record<ConnectorStatus['state'], string> = {
  pronto: '',
  'sem-login': 'falta entrar na conta',
  'sem-chave': 'sem chave',
  'nao-instalado': 'não instalado',
  desligado: 'desligado',
  incompativel: 'precisa de atenção',
}

interface Props {
  label: string
  value: AiChoice
  onChange: (choice: AiChoice) => void
}

/** Escolhe entre as IDEs e as outras conexões. As que não estão prontas aparecem com o motivo. */
export function AiSelect({ label, value, onChange }: Props) {
  const [found, setFound] = useState<ConnectorStatus[] | null>(null)
  const { online, listening } = useIde()
  useEffect(() => {
    let gone = false
    void (known ?? checkConnectors()).then(
      (list) => gone || setFound(list),
      () => gone || setFound([]),
    )
    return () => void (gone = true)
  }, [])

  const key = (connector: ConnectorId, model: string) => `${connector} ${model}`
  const others = (found ?? []).filter(({ id }) => id !== 'ide')
  const ready = others.filter(({ state }) => state === 'pronto')
  const missing = others.filter(({ state }) => state !== 'pronto')
  // Outro programa que fala MCP só existe aqui enquanto está aberto.
  const manual = online.filter((client) => !IDE_CLIENTS.some((id) => id === client))
  const ides: ModelOption[] = [
    ...(found?.find(({ id }) => id === 'ide')?.models ?? []).map((model) =>
      // Quem já falou com o aplicativo está conectado, mesmo que a última verificação seja anterior.
      online.includes(model.id) ? { id: model.id, label: model.label } : model,
    ),
    ...manual.map((client) => ({ id: client, label: `${client}, na IDE` })),
  ]
  const usable = [
    ...ides.filter(({ unavailable }) => !unavailable).map(({ id }) => key('ide', id)),
    ...ready.flatMap(({ id, models }) => [...(hasDefault(id) ? [key(id, '')] : []), ...models.map((model) => key(id, model.id))]),
  ]
  const chosen = key(value.connector, value.model)
  const connected = value.connector === 'ide' ? usable.includes(chosen) : ready.some(({ id }) => id === value.connector)
  return (
    <>
      <label>
        {label}
        <select
          aria-label={label}
          value={chosen}
          onChange={({ target }) => {
            const [connector, ...model] = target.value.split(' ')
            onChange({ connector: connector as ConnectorId, model: model.join(' ') })
          }}
        >
          {!usable.includes(chosen) && (
            <option value={chosen}>
              {!found || connected
                ? aiName(value)
                : value.connector === 'ide' && !value.model
                  ? 'Escolha uma IDE'
                  : `${aiName(value)}, não conectada`}
            </option>
          )}
          {ides.length > 0 && (
            <optgroup label="Na IDE">
              {ides.map((model) => {
                const reason = model.unavailable
                // Já aparece acima como a escolha atual.
                if (reason && key('ide', model.id) === chosen) return null
                return (
                  <option key={model.id} value={key('ide', model.id)} disabled={reason !== undefined}>
                    {model.label}
                    {reason && ` (${reason})`}
                  </option>
                )
              })}
            </optgroup>
          )}
          {ready.map(({ id, models }) => (
            <optgroup key={id} label={placeOf(id)}>
              {hasDefault(id) && <option value={key(id, '')}>{CONNECTOR_NAME[id]}, padrão da conta</option>}
              {models.map((model) => (
                <option key={model.id} value={key(id, model.id)}>
                  {CONNECTOR_NAME[id]}, {model.label}
                </option>
              ))}
            </optgroup>
          ))}
          {missing.length > 0 && (
            <optgroup label="Não conectadas">
              {missing.map(({ id, state }) => (
                <option key={id} disabled value={`falta ${id}`}>
                  {placeOf(id)} ({needsKey(id) && state === 'nao-instalado' ? 'sem chave' : WHY_NOT[state]})
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      {!found && <p className="hint">Procurando as IAs conectadas.</p>}
      {value.connector === 'ide' && connected && (
        <p className="hint">
          {listening.includes(value.model)
            ? 'O agente dela está à escuta.'
            : 'Ao enviar, uma faixa no alto mostra como confirmar no chat dela.'}
        </p>
      )}
      {value.connector === 'ide' && connected && IDE_CLIENTS.some((id) => id === value.model) && (
        <IdeModelForm
          key={value.model}
          client={value.model}
          models={(found?.find(({ id }) => id === value.model)?.models ?? []).map(({ id }) => id.replace(/\[.*$/, ''))}
        />
      )}
      {found && !connected && <p className="hint">Conecte ou escolha outra IA em Configurações, Inteligência artificial.</p>}
    </>
  )
}
