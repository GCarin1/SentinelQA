import { useEffect, useState } from 'react'
import { BROWSER_LABEL } from '../../shared/browsers'
import { axisTop, summarize, type DayCount, type History, type Metrics, type TestHealth } from '../../shared/metrics'
import { SEVERITY_LABEL, type Run } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'

const PERIODS = [7, 30, 90]
const PAGE = 50
const KIND_LABEL: Record<Run['kind'], string> = { teste: 'Teste', agente: 'Agente', texto: 'Texto de bug' }

const number = new Intl.NumberFormat('pt-BR')
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })
const money = (value: number) => `US$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: value < 1 ? 4 : 2 })}`
const duration = (ms: number) => {
  const seconds = Math.round(ms / 1000)
  if (ms < 1000) return `${ms} ms`
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
}
const dayLabel = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`

interface Props {
  /** Muda quando uma execução começa ou termina, e a página busca os dados de novo. */
  activity: number
  notify: (notice: Notice | null) => void
  openTest: (id: number) => void
}

export function ObservabilityPage({ activity, notify, openTest }: Props) {
  const [days, setDays] = useState(30)
  // O período fica junto com os dados: enquanto o novo não chega, a tela segue coerente com o anterior.
  const [loaded, setLoaded] = useState<{ days: number; history: History } | null>(null)

  useEffect(() => {
    let current = true
    sentinel
      .history(days)
      .then((history) => current && setLoaded({ days, history }))
      .catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
    return () => {
      current = false
    }
  }, [days, activity])

  if (!loaded) return null
  const metrics = summarize(loaded.history, loaded.days)
  return (
    <div className="observability scroll" aria-busy={loaded.days !== days}>
      <div className="row">
        <h2>Observabilidade</h2>
        <div className="segmented" role="group" aria-label="Período">
          {PERIODS.map((value) => (
            <button key={value} aria-pressed={value === days} onClick={() => setDays(value)}>
              {value} dias
            </button>
          ))}
        </div>
      </div>
      <Tiles metrics={metrics} />
      <div className="charts">
        <RunsChart days={metrics.days} />
        <SeverityChart metrics={metrics} />
      </div>
      <HealthTable key={`saude-${loaded.days}`} health={metrics.health} openTest={openTest} />
      <RunList key={loaded.days} runs={loaded.history.runs} />
    </div>
  )
}

function Tiles({ metrics }: { metrics: Metrics }) {
  const { passRate, passed, testRuns, bugs, aiRuns, costUsd, unpriced } = metrics
  const tiles = [
    {
      label: 'Aprovação dos testes',
      value: passRate === null ? 'Sem dados' : percent.format(passRate),
      hint: testRuns ? `${number.format(passed)} de ${number.format(testRuns)} execuções` : 'Nenhum teste executado',
    },
    { label: 'Execuções de teste', value: number.format(testRuns), hint: `${number.format(testRuns - passed)} com falha` },
    { label: 'Bugs registrados', value: number.format(bugs), hint: `${number.format(metrics.severities[0]!.count)} de severidade crítica` },
    { label: 'Execuções com IA', value: number.format(aiRuns), hint: 'Agentes e textos de bug' },
    {
      label: 'Custo informado da IA',
      value: costUsd === null ? 'Indisponível' : money(costUsd),
      hint: aiRuns === 0 ? 'Nenhuma execução com IA' : unpriced ? `${number.format(unpriced)} sem custo informado` : 'Na assinatura, é uma estimativa',
    },
  ]
  return (
    <dl className="tiles">
      {tiles.map(({ label, value, hint }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
          <small>{hint}</small>
        </div>
      ))}
    </dl>
  )
}

function RunsChart({ days }: { days: DayCount[] }) {
  const [active, setActive] = useState<number | null>(null)
  const total = (day: DayCount) => day.passed + day.failed
  const top = axisTop(Math.max(...days.map(total)))
  const every = days.length <= 7 ? 1 : days.length <= 30 ? 5 : 15
  const day = active === null ? null : days[active]
  const empty = days.every((item) => total(item) === 0)
  return (
    <section className="chart" aria-label="Execuções de teste por dia">
      <div className="row">
        <h3>Execuções de teste por dia</h3>
        <div className="legend">
          <span><i className="passed" /> Passou</span>
          <span><i className="failed" /> Falhou</span>
        </div>
      </div>
      {empty ? (
        <p className="hint">Nenhum teste executado no período. Rode um teste salvo na página Testes.</p>
      ) : (
        <>
          <div className="plot" onPointerLeave={() => setActive(null)}>
            {[top, top / 2, 0].map((tick) => (
              <span key={tick} className="tick" style={{ bottom: `${(tick / top) * 100}%` }}>
                {number.format(tick)}
              </span>
            ))}
            <ol>
              {days.map((item, index) => (
                <li
                  key={item.day}
                  tabIndex={total(item) ? 0 : undefined}
                  aria-label={`${dayLabel(item.day)}: ${item.passed} passou, ${item.failed} falhou`}
                  onPointerEnter={() => setActive(index)}
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive(null)}
                >
                  {item.failed > 0 && <i className="failed" style={{ height: `${(item.failed / top) * 100}%` }} />}
                  {item.passed > 0 && <i className="passed" style={{ height: `${(item.passed / top) * 100}%` }} />}
                  {(days.length - 1 - index) % every === 0 && <small>{dayLabel(item.day)}</small>}
                </li>
              ))}
            </ol>
            {day && (
              <div className={`tip ${active! > days.length / 2 ? 'left' : ''}`} style={{ '--at': (active! + 0.5) / days.length } as React.CSSProperties}>
                <small>{dayLabel(day.day)}</small>
                <span><i className="passed" /> <strong>{day.passed}</strong> passou</span>
                <span><i className="failed" /> <strong>{day.failed}</strong> falhou</span>
              </div>
            )}
          </div>
          <details>
            <summary>Ver em tabela</summary>
            <table className="numbers">
              <thead>
                <tr><th>Dia</th><th>Passou</th><th>Falhou</th></tr>
              </thead>
              <tbody>
                {days.filter(total).toReversed().map((item) => (
                  <tr key={item.day}><td>{dayLabel(item.day)}</td><td>{item.passed}</td><td>{item.failed}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  )
}

function SeverityChart({ metrics }: { metrics: Metrics }) {
  const max = Math.max(1, ...metrics.severities.map(({ count }) => count))
  return (
    <section className="chart" aria-label="Bugs por severidade">
      <h3>Bugs por severidade</h3>
      {metrics.bugs === 0 ? (
        <p className="hint">Nenhum bug registrado no período.</p>
      ) : (
        <ul className="bars">
          {metrics.severities.map(({ severity, count }) => (
            <li key={severity}>
              <span>{SEVERITY_LABEL[severity]}</span>
              <span className="track">
                {count > 0 && <i style={{ width: `${(count / max) * 100}%` }} />}
                <strong>{number.format(count)}</strong>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

type Order = 'falhas' | 'duracao'

function HealthTable({ health, openTest }: { health: TestHealth[]; openTest: (id: number) => void }) {
  const [shown, setShown] = useState(5)
  const [order, setOrder] = useState<Order>('falhas')
  if (health.length === 0) return null
  const unstable = health.filter((test) => test.unstable).length
  const sorted = order === 'falhas' ? health : health.toSorted((a, b) => b.averageMs - a.averageMs)
  return (
    <section className="health" aria-label="Saúde dos testes">
      <div className="row">
        <h3>Saúde dos testes</h3>
        <div className="segmented" role="group" aria-label="Ordenar">
          <button aria-pressed={order === 'falhas'} onClick={() => setOrder('falhas')}>
            Mais falhas
          </button>
          <button aria-pressed={order === 'duracao'} onClick={() => setOrder('duracao')}>
            Mais lentos
          </button>
        </div>
      </div>
      <p className="hint">
        {unstable === 0 ? 'Nenhum teste instável no período.' : unstable === 1 ? '1 teste instável no período.' : `${unstable} testes instáveis no período.`} Entram os testes ainda salvos,
        com execuções feitas a partir do beta 7.
      </p>
      <table>
        <thead>
          <tr><th>Teste</th><th>Falhas</th><th>Taxa de falha</th><th>Duração média</th><th>Situação</th></tr>
        </thead>
        <tbody>
          {sorted.slice(0, shown).map(({ id, name, runs, failed, averageMs, unstable }) => (
            <tr key={id}>
              <td><button className="link" onClick={() => openTest(id)}>{name}</button></td>
              <td>{number.format(failed)} de {number.format(runs)}</td>
              <td>{percent.format(failed / runs)}</td>
              <td>{duration(Math.round(averageMs))}</td>
              <td>{unstable ? 'Instável' : failed === 0 ? 'Estável' : 'Com falhas'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {sorted.length > shown && <button onClick={() => setShown(shown + 20)}>Mostrar mais testes</button>}
    </section>
  )
}

function RunList({ runs }: { runs: Run[] }) {
  const [shown, setShown] = useState(PAGE)
  return (
    <section className="history" aria-label="Histórico">
      <h3>Histórico</h3>
      {runs.length === 0 && <p className="hint">Nada executado no período.</p>}
      {runs.slice(0, shown).map((run) => (
        <details key={run.id}>
          <summary>
            <i className={`dot ${run.ok ? 'passed' : 'failed'}`} />
            <span className="title">{run.title}</span>
            <small>{KIND_LABEL[run.kind]}</small>
            <small>{run.ok ? 'Concluído' : 'Falhou'}</small>
            <small>{duration(run.durationMs)}</small>
            <small>{run.kind === 'teste' ? 'Sem IA' : run.costUsd === null ? 'Custo indisponível' : money(run.costUsd)}</small>
            <small>{new Date(run.startedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small>
          </summary>
          <div>
            <p className="hint">
              {[run.connector, run.model, run.browser && BROWSER_LABEL[run.browser]].filter(Boolean).join(', ') || 'Sem detalhes da conexão'}
            </p>
            {run.message && <p className="error-text">{run.message}</p>}
            <ol>
              {run.actions.map((action, index) => (
                <li key={index} className={action.ok ? undefined : 'error-text'}>
                  {action.text}
                  {!action.ok && ' (falhou)'}
                </li>
              ))}
            </ol>
          </div>
        </details>
      ))}
      {runs.length > shown && <button onClick={() => setShown(shown + PAGE)}>Mostrar mais</button>}
    </section>
  )
}
