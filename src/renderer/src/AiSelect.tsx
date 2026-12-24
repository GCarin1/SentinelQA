import { useEffect, useId, useState } from 'react'
import { CONNECTOR_NAME, needsKey, type ConnectorId } from '../../shared/connectors'
import { IDE_CLIENTS } from '../../shared/ide'
import { aiName, hasDefaultModel as hasDefault } from '../../shared/task-models'
import type { AiChoice, ConnectorStatus, ModelOption } from '../../shared/types'
import { sentinel } from './bridge'
import { IdeModelForm } from './IdeModelForm'
import { useIde } from './ideState'

export { aiName }

/** Verificar as conexões abre programas, então o resultado serve a todas as telas até a próxima verificação. */
let known: Promise<ConnectorStatus[]> | null = null
const watchers = new Set<(list: ConnectorStatus[]) => void>()

export function checkConnectors(): Promise<ConnectorStatus[]> {
  const checking = sentinel.connectors()
  known = checking
  checking.then(
    (list) => known === checking && watchers.forEach((watch) => watch(list)),
    () => known === checking && (known = null),
  )
  return checking
}

/** As conexões, atualizadas a cada verificação. Null enquanto a primeira não termina. */
export function useConnectors(): ConnectorStatus[] | null {
  const [found, setFound] = useState<ConnectorStatus[] | null>(null)
  useEffect(() => {
    let gone = false
    watchers.add(setFound)
    void (known ?? checkConnectors()).then(
      // Uma verificação mais nova pode ter terminado antes.
      (list) => gone || setFound((now) => now ?? list),
      () => gone || setFound((now) => now ?? []),
    )
    return () => {
      gone = true
      watchers.delete(setFound)
    }
  }, [])
  return found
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
  id?: string
  label: string
  /** Null é a IA de sempre, só com `usual`. */
  value: AiChoice | null
  onChange: (choice: AiChoice | null) => void
  /** Só a IDE está liberada. */
  ideOnly: boolean
  /** Oferece primeiro a IA de sempre. */
  usual?: boolean
  /** Sem as dicas e o formulário da IDE. Só avisa o que precisa de ação. */
  compact?: boolean
}

/** Escolhe entre as IDEs e as outras conexões. As que não estão prontas aparecem com o motivo. */
export function AiSelect({ id: field, label, value, onChange, ideOnly, usual = false, compact = false }: Props) {
  const notice = useId()
  const found = useConnectors()
  const { online, listening } = useIde()

  const key = (connector: ConnectorId, model: string) => `${connector} ${model}`
  const others = (found ?? []).filter(({ id }) => id !== 'ide' && !ideOnly)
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
  const chosen = value ? key(value.connector, value.model) : ''
  const connected = !value || (value.connector === 'ide' ? usable.includes(chosen) : ready.some(({ id }) => id === value.connector))
  const blocked = ideOnly && value !== null && value.connector !== 'ide'
  // Só o modelo de uma tarefa é conferido antes do uso. Uma lista vazia não diz que ele acabou.
  const gone = compact && connected && value !== null && !usable.includes(chosen) && ready.some(({ id, models }) => id === value.connector && models.length > 0)
  const trouble = !found || !value
    ? ''
    : blocked
      ? 'Só a IDE está liberada. Escolha uma IDE.'
      : !connected
        ? 'Conecte de novo ou volte à IA de sempre.'
        : gone
          ? 'Escolha outro modelo ou volte à IA de sempre.'
          : ''
  return (
    <>
      <label>
        {label}
        <select
          id={field}
          aria-label={label}
          aria-describedby={compact && trouble ? notice : undefined}
          value={chosen}
          onChange={({ target }) => {
            if (!target.value) return onChange(null)
            const [connector, ...model] = target.value.split(' ')
            onChange({ connector: connector as ConnectorId, model: model.join(' ') })
          }}
        >
          {usual && <option value="">A IA de sempre</option>}
          {value && !usable.includes(chosen) && (
            <option value={chosen}>
              {blocked
                ? `${aiName(value)}, não liberada`
                : gone
                  ? `${aiName(value)}, não disponível`
                  : !found || connected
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
      {compact && trouble && (
        <p className="warning-text" id={notice}>
          {trouble}
        </p>
      )}
      {!compact && !found && <p className="hint">Procurando as IAs conectadas.</p>}
      {!compact && value?.connector === 'ide' && connected && (
        <p className="hint">
          {listening.includes(value.model)
            ? 'O agente dela está à escuta.'
            : 'Ao enviar, uma faixa no alto mostra como confirmar no chat dela.'}
        </p>
      )}
      {!compact && value?.connector === 'ide' && connected && IDE_CLIENTS.some((id) => id === value.model) && (
        <IdeModelForm
          key={value.model}
          client={value.model}
          models={(found?.find(({ id }) => id === value.model)?.models ?? []).map(({ id }) => id.replace(/\[.*$/, ''))}
        />
      )}
      {!compact && found && !connected && (
        <p className="hint">{blocked ? 'Só a IDE está liberada. Escolha uma IDE.' : 'Conecte ou escolha outra IA em Configurações, Inteligência artificial.'}</p>
      )}
    </>
  )
}
