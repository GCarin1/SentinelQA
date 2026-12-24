import { useEffect, useId, useState } from 'react'
import {
  BAD_AMOUNT,
  isNear,
  isOver,
  monthName,
  parseAmount,
  percentOf,
  priceKey,
  usd,
  type SpendGauge,
  type SpendingView,
  type SpendSource,
} from '../../shared/spending'
import { CONNECTOR_NAME } from '../../shared/connectors'
import type { Settings } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { useUnsaved } from './unsaved'
import { Badge } from './ui/Badge'

const written = (value: number | null) =>
  value === null ? '' : value.toLocaleString('pt-BR', { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 4 })

interface MoneyInputProps {
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string
  error?: string
}

export function MoneyInput({ label, value, onChange, hint, error }: MoneyInputProps) {
  const id = useId()
  return (
    <div className="money">
      <label>
        {label}
        <span className="usd">
          <i aria-hidden>US$</i>
          <input
            inputMode="decimal"
            autoComplete="off"
            value={value}
            aria-invalid={error ? true : undefined}
            aria-describedby={error || hint ? id : undefined}
            onChange={({ target }) => onChange(target.value)}
          />
        </span>
      </label>
      {(error || hint) && (
        <small id={id} className={error ? 'error-text' : undefined} role={error ? 'alert' : undefined}>
          {error || hint}
        </small>
      )}
    </div>
  )
}

export function SpendBar({ gauge, label }: { gauge: Pick<SpendGauge, 'spent' | 'limit'>; label: string }) {
  return (
    <div className={isNear(gauge) || isOver(gauge) ? 'gauge warn' : 'gauge'}>
      <progress
        max={gauge.limit}
        value={Math.min(gauge.spent, gauge.limit)}
        aria-label={`${label}: ${usd(gauge.spent)} de ${usd(gauge.limit)}`}
      />
      <small aria-hidden>80%</small>
    </div>
  )
}

const LOCAL = (['ollama', 'lmstudio'] as const).map((id) => CONNECTOR_NAME[id])

const originOf = ({ name, costUsd, unpriced }: SpendSource): string =>
  LOCAL.includes(name) ? 'Modelo local, não é cobrado' : costUsd === null ? 'Não conta no limite' : unpriced ? `Estimado, ${unpriced} com custo incompleto` : 'Estimado'

interface Props {
  settings: Settings
  /** Relê as preferências depois de salvar. */
  reload: () => Promise<unknown>
  notify: (notice: Notice) => void
  /** Muda quando a pessoa pede para verificar de novo. */
  round: number
}

/** Quanto a IA pode custar por agente e por mês, e quanto já custou neste mês. */
export function SpendSettings({ settings: { spendLimits }, reload, notify, round }: Props) {
  const [run, setRun] = useState(written(spendLimits.run))
  const [month, setMonth] = useState(written(spendLimits.month))
  const [view, setView] = useState<SpendingView | null>(null)
  const [failed, setFailed] = useState('')
  const [tried, setTried] = useState(false)
  // Só um limite que mudou troca o campo: salvar outra preferência não apaga o que está sendo escrito.
  useEffect(() => setRun(written(spendLimits.run)), [spendLimits.run])
  useEffect(() => setMonth(written(spendLimits.month)), [spendLimits.month])
  useEffect(() => {
    void sentinel.spending().then(setView, (error) => setFailed(messageOf(error)))
  }, [spendLimits, round])

  useUnsaved('os limites de gasto', run !== written(spendLimits.run) || month !== written(spendLimits.month))

  const read = { run: parseAmount(run), month: parseAmount(month) }
  const wrong = (value: number | null) => (tried && value !== null && !(value >= 0.01) ? BAD_AMOUNT : undefined)
  const save = async () => {
    setTried(true)
    if (Object.values(read).some((value) => value !== null && !(value >= 0.01))) return
    try {
      await sentinel.setSettings({ spendLimits: read })
      await reload()
      setTried(false)
      notify({ kind: 'ok', text: 'Limites salvos. Já valem para os agentes em execução.' })
    } catch (error) {
      notify({ kind: 'erro', text: messageOf(error) })
    }
  }
  const name = monthName().replace(/^./, (letter) => letter.toUpperCase())
  const gauge = view && view.limit !== null ? { spent: view.spent, limit: view.limit } : null
  return (
    <div className="connector-group">
      <h3>Limite de gasto</h3>
      <p className="hint">
        Vale para os agentes, os textos de bug e as correções de teste feitas com IA. Aos 80%, o SentinelQA avisa. Ao chegar ao limite, o
        agente termina a rodada, para e pergunta o que fazer: nada do que ele já salvou se perde.
      </p>
      <div className="spend">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void save()
          }}
        >
          <MoneyInput
            label="Por execução"
            value={run}
            onChange={setRun}
            hint="Cada agente, do início ao fim. Vazio: sem limite."
            error={wrong(read.run)}
          />
          <MoneyInput
            label="Por mês"
            value={month}
            onChange={setMonth}
            hint="Tudo o que este computador gastar. Recomeça no dia 1º. Vazio: sem limite."
            error={wrong(read.month)}
          />
          <div>
            <button className="primary">Salvar limites</button>
          </div>
        </form>
        <section aria-label={`Gasto de ${monthName()}`}>
          <div className="row">
            <h4>{name}</h4>
            {view && !gauge && <Badge tone="neutro">Sem limite</Badge>}
            {gauge && isNear(gauge) && <Badge tone="aviso">Perto do limite</Badge>}
            {gauge && isOver(gauge) && <Badge tone="erro">No limite</Badge>}
          </div>
          {failed && <p className="error-text">{failed}</p>}
          {view && (
            <>
              <div>
                <strong className="big">{usd(view.spent)}</strong>
                {gauge && (
                  <span className="hint">
                    {' '}
                    de {usd(gauge.limit)}, {percentOf(gauge)}%
                  </span>
                )}
              </div>
              {gauge && <SpendBar gauge={gauge} label={`Gasto de ${monthName()}`} />}
              {view.sources.length > 0 ? (
                <table className="sources">
                  <thead>
                    <tr>
                      <th scope="col">Conexão</th>
                      <th scope="col">Execuções</th>
                      <th scope="col">Gasto</th>
                      <th scope="col">Origem do valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.sources.map((source) => (
                      <tr key={source.name}>
                        <td>{source.name}</td>
                        <td>{source.runs}</td>
                        <td>{LOCAL.includes(source.name) ? 'Sem custo' : source.costUsd === null ? 'Desconhecido' : usd(source.costUsd)}</td>
                        <td>{originOf(source)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="hint">Nenhum uso de IA neste mês.</p>
              )}
              <small>
                Os valores são estimados. Na assinatura, pelo preço da API: não é o que você paga. Na chave de API, pelos preços que você
                informa junto do modelo.
              </small>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

interface PriceProps {
  connector: 'anthropic' | 'openai'
  model: string
  settings: Settings
  reload: () => Promise<unknown>
}

/** Preço do modelo escolhido. O provedor informa os tokens, mas não o custo. */
export function PriceForm({ connector, model, settings: { prices }, reload }: PriceProps) {
  const key = priceKey(connector, model)
  const saved = prices[key]
  const [draft, setDraft] = useState([written(saved?.priceIn ?? null), written(saved?.priceOut ?? null)])
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const save = async () => {
    const [priceIn, priceOut] = draft.map(parseAmount)
    const { [key]: _old, ...others } = prices
    try {
      const empty = priceIn === null && priceOut === null
      if (!empty && (priceIn == null || priceOut == null || Number.isNaN(priceIn) || Number.isNaN(priceOut)))
        throw new Error('Escreva os dois preços, como 3,00 e 15,00, ou deixe os dois vazios.')
      await sentinel.setSettings({ prices: empty ? others : { ...others, [key]: { priceIn: priceIn!, priceOut: priceOut! } } })
      await reload()
      setNote({ ok: true, text: empty ? 'Preço apagado. O gasto deste modelo não conta no limite.' : 'Preço salvo. Vale a partir da próxima resposta.' })
    } catch (error) {
      setNote({ ok: false, text: messageOf(error) })
    }
  }
  return (
    <details className="price-form">
      <summary>
        {saved ? `Preço: ${usd(saved.priceIn)} e ${usd(saved.priceOut)} por milhão de tokens` : 'Informar o preço, para contar no limite de gasto'}
      </summary>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <div className="prices">
          {['Entrada, por milhão', 'Saída, por milhão'].map((label, index) => (
            <MoneyInput
              key={label}
              label={label}
              value={draft[index]!}
              onChange={(value) => setDraft(draft.map((old, at) => (at === index ? value : old)))}
            />
          ))}
        </div>
        <p className="hint">
          O preço está na página do provedor e vale só para {model}. O que o provedor reaproveita do cache conta pelo preço cheio, então o
          valor real pode ser um pouco diferente.
        </p>
        <button>Salvar preço</button>
        {note && (
          <p className={note.ok ? 'hint' : 'error-text'} role="status">
            {note.text}
          </p>
        )}
      </form>
    </details>
  )
}
