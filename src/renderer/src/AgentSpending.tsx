import { Play, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { isLocal } from '../../shared/connectors'
import {
  hasKnownCost,
  isNear,
  isOver,
  monthName,
  monthOver,
  nextMonthName,
  parseAmount,
  percentOf,
  stopsAtMonth,
  usd,
  type SpendGauge,
} from '../../shared/spending'
import type { AgentState, AiChoice, Settings } from '../../shared/types'
import { messageOf, sentinel } from './bridge'
import { MoneyInput, SpendBar } from './SpendSettings'

/** Quanto este agente já gastou, com a barra quando há um limite por execução. */
export function SpendProgress({ agent }: { agent: AgentState }) {
  const gauge = agent.gauges.find(({ kind }) => kind === 'execucao')
  // Um modelo local não é cobrado.
  if (isLocal(agent.connector)) return null
  if (agent.costUsd === null) {
    // Antes da primeira resposta ainda não dá para saber.
    if (agent.running && agent.turn < 2) return null
    return <small>Gasto desconhecido: esta conexão não informa o custo ou falta o preço do modelo.</small>
  }
  return (
    <>
      <div className="row">
        <span>
          Gasto {usd(agent.costUsd)}
          {gauge && ` de ${usd(gauge.limit)}`}
        </span>
        <small>{agent.unpriced ? `estimado, sem contar ${agent.unpriced} ${agent.unpriced === 1 ? 'pedido' : 'pedidos'} de custo desconhecido` : 'estimado'}</small>
      </div>
      {gauge && agent.running && !agent.paused && <SpendBar gauge={gauge} label="Gasto desta execução" />}
    </>
  )
}

/** Um aviso por limite que passou de 80%. */
export function SpendWarnings({ agent, openSettings }: { agent: AgentState; openSettings: () => void }) {
  const near = agent.running ? agent.gauges.filter(isNear) : []
  if (!near.length) return null
  return (
    <div className="note warn">
      <TriangleAlert size={15} aria-hidden />
      <div>
        {near.map((gauge) => (
          <div key={gauge.kind} role="status">
            <strong>
              {gauge.kind === 'execucao'
                ? `Esta execução já usou ${percentOf(gauge)}% do limite`
                : `${percentOf(gauge)}% do limite de ${monthName()} já foi usado`}
            </strong>
          </div>
        ))}
        {near.length === 1 && <span>Em {usd(near[0]!.limit)} o agente para e pergunta se deve continuar.</span>}
        <button className="link" onClick={openSettings}>
          Mudar o limite
        </button>
      </div>
    </div>
  )
}

const ACTION = { aumentar: 'Aumentar e continuar', 'so-esta': 'Continuar esta execução', parar: 'Parar o agente' }

/** O agente parou no limite. Nada vem escolhido: continuar custa dinheiro, e parar encerra o trabalho. */
export function SpendPause({ agent, reload }: { agent: AgentState; reload: () => Promise<unknown> }) {
  const [way, setWay] = useState<keyof typeof ACTION | null>(null)
  const [amount, setAmount] = useState('')
  const [wrong, setWrong] = useState('')
  const [busy, setBusy] = useState(false)
  const month = agent.paused === 'mes'
  const saved = agent.testIds.length
  const run = agent.gauges.find(({ kind }) => kind === 'execucao')
  const missing = agent.planned - saved

  const go = async () => {
    if (!way) return
    const limit = parseAmount(amount)
    if (way === 'aumentar' && !(limit !== null && limit > 0)) return setWrong('Escreva o novo limite em dólar, como 1,50.')
    setBusy(true)
    try {
      await sentinel.continueAgent(agent.id, way === 'aumentar' ? { way, limit: limit! } : { way })
      await reload()
    } catch (error) {
      setWrong(messageOf(error))
    } finally {
      setBusy(false)
    }
  }
  const option = (id: keyof typeof ACTION, title: string, detail: string) => (
    <label>
      <input
        type="radio"
        name={`gasto-${agent.id}`}
        checked={way === id}
        onChange={() => {
          setWay(id)
          setWrong('')
        }}
      />
      <span>{title}</span>
      <small>{detail}</small>
    </label>
  )
  return (
    <section className="agent-waiting" tabIndex={-1} role="alert" aria-label="O agente espera você">
      <strong>{agent.waiting}</strong>
      <p className="hint">
        O custo é estimado.
        {agent.mode !== 'tarefa' &&
          missing > 0 &&
          ` ${missing === 1 ? 'Falta' : 'Faltam'} ${missing} de ${agent.planned} ${agent.planned === 1 ? 'cenário' : 'cenários'}.`}
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void go()
        }}
      >
        <fieldset className="next-ways">
          <legend>Como seguir?</legend>
          <div className={way === 'aumentar' ? 'on' : undefined}>
            {option(
              'aumentar',
              month ? 'Aumentar o limite do mês e continuar' : 'Aumentar o limite e continuar',
              month ? 'Os outros agentes parados no mês também continuam' : 'Vale também para as próximas execuções',
            )}
            {way === 'aumentar' && (
              <div className="sub">
                <MoneyInput
                  label={month ? 'Novo limite por mês' : 'Novo limite por execução'}
                  value={amount}
                  onChange={setAmount}
                  error={wrong}
                />
              </div>
            )}
          </div>
          <div className={way === 'so-esta' ? 'on' : undefined}>
            {option(
              'so-esta',
              'Continuar só esta execução',
              month
                ? `${run ? `O limite por execução, de ${usd(run.limit)}, continua valendo. ` : ''}Agentes novos esperam o mês virar ou um limite maior`
                : 'Sem limite nela. As próximas seguem com o de agora, e o limite do mês continua valendo',
            )}
          </div>
          <div className={way === 'parar' ? 'on' : undefined}>
            {option(
              'parar',
              'Parar aqui',
              saved === 0 ? 'Nenhum teste foi salvo ainda' : saved === 1 ? 'O teste já salvo fica' : `Os ${saved} testes já salvos ficam`,
            )}
          </div>
        </fieldset>
        {wrong && way !== 'aumentar' && <p className="error-text">{wrong}</p>}
        <button className="primary" disabled={!way || busy}>
          {way !== 'parar' && way && <Play size={14} aria-hidden />} {way ? ACTION[way] : 'Escolha como seguir'}
        </button>
      </form>
    </section>
  )
}

export interface StartMoneyState {
  month: SpendGauge | null
  blocked: boolean
  /** Um limite existe, mas o custo desta conexão não entra nele. */
  unknown: 'preco' | 'conexao' | null
}

/** O que o gasto do mês diz sobre começar um agente com esta conexão. */
export function useStartMoney(ai: AiChoice, settings: Settings): StartMoneyState {
  const { spendLimits } = settings
  const [spent, setSpent] = useState<number | null>(null)
  useEffect(() => {
    let gone = false
    const read = () =>
      void sentinel.spending().then(
        (view) => gone || setSpent(view.spent),
        () => {},
      )
    read()
    // Outro agente pode gastar, e o mês pode virar, com o formulário aberto.
    const timer = setInterval(read, 30_000)
    return () => {
      gone = true
      clearInterval(timer)
    }
  }, [spendLimits])
  const month =
    spendLimits.month !== null && spent !== null && stopsAtMonth(ai.connector)
      ? { kind: 'mes' as const, spent, limit: spendLimits.month }
      : null
  const limited = spendLimits.run !== null || (spendLimits.month !== null && !isLocal(ai.connector))
  return {
    month,
    blocked: month !== null && isOver(month),
    unknown:
      !limited || hasKnownCost(ai, settings) ? null : ai.connector === 'anthropic' || ai.connector === 'openai' || ai.connector === 'ide' ? 'preco' : 'conexao',
  }
}

export function StartMoney({ money: { month, blocked, unknown }, openSettings }: { money: StartMoneyState; openSettings: () => void }) {
  const change = (label: string) => (
    <button type="button" className="link" onClick={openSettings}>
      {label}
    </button>
  )
  if (month && blocked)
    return (
      <div className="note error" role="status">
        <TriangleAlert size={15} aria-hidden />
        <div>
          <strong>{monthOver(month.limit)}</strong>
          <span>Aumente o limite ou use um modelo local. O limite recomeça em 1º de {nextMonthName()}.</span>
          {change('Mudar o limite')}
        </div>
      </div>
    )
  return (
    <>
      {month && isNear(month) && (
        <div className="note warn" role="status">
          <TriangleAlert size={15} aria-hidden />
          <div>
            <strong>
              Restam {usd(month.limit - month.spent)} em {monthName()}
            </strong>
            <span>{percentOf(month)}% do limite do mês já foi usado.</span>
          </div>
        </div>
      )}
      {unknown && (
        <div className="note">
          <div>
            <span>
              {unknown === 'preco'
                ? 'Falta o preço deste modelo: sem ele, o gasto deste agente não conta no limite. Para informar, escolha o modelo no cartão da conexão ou em Um modelo por tarefa, em Configurações.'
                : 'Esta conexão não informa o custo: o gasto deste agente não conta no limite.'}
            </span>
            {unknown === 'preco' && change('Informar o preço')}
          </div>
        </div>
      )}
    </>
  )
}
