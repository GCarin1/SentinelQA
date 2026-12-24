import { ChevronRight, TrendingDown, TrendingUp } from 'lucide-react'
import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { NETWORK_PHRASE } from '../../shared/condition'
import { attemptsText, passedOnRetry } from '../../shared/history'
import { placeOf } from '../../shared/browsers'
import { axisTop, byWeek, splitPeriods, summarize, type DayCount, type History, type Metrics, type TestHealth } from '../../shared/metrics'
import { passMet, shownRate, unstableGoal, unstableMet } from '../../shared/goals'
import type { Goals } from '../../shared/preferences'
import { countProblems, PROBLEM_LEVEL_LABEL, type ProblemCount } from '../../shared/problems'
import { SEVERITY_LABEL, type Run } from '../../shared/types'
import { cachedShare, type ContextUse, type TokenUse } from '../../shared/budget'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { Badge, StatusIcon } from './ui/Badge'
import { Skeleton } from './ui/EmptyState'

const PERIODS = [7, 30, 90]
const PAGE = 50
const KIND_LABEL: Record<Run['kind'], string> = { teste: 'Teste', agente: 'Agente', texto: 'Texto de bug' }

const number = new Intl.NumberFormat('pt-BR')
/** Só o que é inteiro aparece como 100%, e o que existe nunca aparece como 0%. */
const percent = { format: (share: number) => `${share > 0 && share < 1 ? Math.min(99, Math.max(1, Math.round(share * 100))) : Math.round(share * 100)}%` }
const money = (value: number) =>
  `US$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: value < 1 ? 4 : 2 })}`
const duration = (ms: number) => {
  const seconds = Math.round(ms / 1000)
  if (ms < 1000) return `${ms} ms`
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
}
const dayLabel = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`

interface Props {
  /** Muda quando uma execução começa ou termina, e a página busca os dados de novo. */
  activity: number
  /** Metas de Configurações. Só aparecem aqui. */
  goals: Goals
  notify: (notice: Notice | null) => void
  openTest: (id: number) => void
}

export function ObservabilityPage({ activity, goals, notify, openTest }: Props) {
  const [days, setDays] = useState(30)
  // O período fica junto com os dados: enquanto o novo não chega, a tela segue coerente com o anterior.
  const [loaded, setLoaded] = useState<{ days: number; history: History } | null>(null)

  const [problems, setProblems] = useState<ProblemCount | null>(null)

  useEffect(() => {
    sentinel.listTests().then(
      (tests) => setProblems(countProblems('acessibilidade', tests)),
      (error) => notify({ kind: 'erro', text: messageOf(error) }),
    )
  }, [activity])

  useEffect(() => {
    let current = true
    sentinel
      .history(days * 2)
      .then((history) => current && setLoaded({ days, history }))
      .catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
    return () => {
      current = false
    }
  }, [days, activity])

  if (!loaded) return <Skeleton />
  const { current, previous } = splitPeriods(loaded.history, loaded.days)
  const metrics = summarize(current, loaded.days)
  const weekly = loaded.days > 30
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
      <Tiles metrics={metrics} goals={goals} before={summarize(previous, loaded.days)} days={loaded.days} />
      <div className="charts">
        <RunsChart key={loaded.days} days={weekly ? byWeek(metrics.days) : metrics.days} weekly={weekly} />
        <SeverityChart metrics={metrics} />
        {problems && problems.tests > 0 && <ProblemsChart problems={problems} openTest={openTest} />}
      </div>
      <HealthTable key={`saude-${loaded.days}`} health={metrics.health} goals={goals} openTest={openTest} />
      <RunList key={loaded.days} runs={current.runs} />
    </div>
  )
}

/** Diferença para o período anterior. Sem dados antes, não há o que comparar. */
function Change({
  now,
  before,
  unit = '',
  good,
  days,
}: {
  now: number
  before: number | null
  unit?: string
  good?: 'mais' | 'menos'
  days: number
}) {
  if (before === null) return null
  const change = Math.round(now - before)
  if (change === 0) return <small>Igual aos {days} dias anteriores</small>
  const up = change > 0
  const Icon = up ? TrendingUp : TrendingDown
  const tone = !good ? '' : up === (good === 'mais') ? 'ok-text' : 'error-text'
  return (
    <small className="change">
      <Icon size={13} className={tone} aria-hidden /> {number.format(Math.abs(change))}
      {unit} a {up ? 'mais' : 'menos'} que nos {days} dias anteriores
    </small>
  )
}

function Tiles({ metrics, goals, before, days }: { metrics: Metrics; goals: Goals; before: Metrics; days: number }) {
  const { passRate, passed, testRuns, bugs, aiRuns, costUsd, unpriced, estimatedTokens, usage } = metrics
  const met = passMet(goals, passed, testRuns)
  const unstable = metrics.health.filter((test) => test.unstable).length
  const tiles: { label: string; value: string; hint: string; goal?: ReactNode; below?: boolean; change?: ReactNode }[] = [
    {
      label: 'Aprovação dos testes',
      value: passRate === null ? 'Sem dados' : goals.pass === null ? percent.format(passRate) : shownRate(passed, testRuns),
      hint: testRuns ? `${number.format(passed)} de ${number.format(testRuns)} execuções` : 'Nenhum teste executado',
      below: met === false,
      goal: (goals.pass !== null || unstableMet(goals, unstable, testRuns) === false) && (
        <div className="goal">
          {goals.pass !== null &&
            (met === null ? (
              <small>Meta: {goals.pass}%. Sem execuções para comparar.</small>
            ) : (
              <>
                <Badge tone={met ? 'ok' : 'aviso'}>{met ? 'Meta atingida' : 'Abaixo da meta'}</Badge>
                <small>Meta: {goals.pass}%</small>
              </>
            ))}
          {unstableMet(goals, unstable, testRuns) === false && (
            <button
              className="link"
              onClick={() => {
                const title = document.getElementById(HEALTH)
                title?.scrollIntoView({ block: 'start' })
                title?.focus({ preventScroll: true })
              }}
            >
              {unstable === 1 ? '1 instável' : `${number.format(unstable)} instáveis`}, acima da meta
            </button>
          )}
        </div>
      ),
      change: passRate !== null && (
        <Change
          now={Math.round(passRate * 100)}
          before={before.passRate === null ? null : Math.round(before.passRate * 100)}
          unit=" pontos"
          good="mais"
          days={days}
        />
      ),
    },
    {
      label: 'Execuções de teste',
      value: number.format(testRuns),
      hint: `${number.format(testRuns - passed)} com falha`,
      change: <Change now={testRuns} before={before.testRuns || null} days={days} />,
    },
    {
      label: 'Bugs registrados',
      value: number.format(bugs),
      hint: `${number.format(metrics.severities[0]!.count)} de severidade crítica`,
      change: <Change now={bugs} before={before.bugs || null} days={days} />,
    },
    { label: 'Execuções com IA', value: number.format(aiRuns), hint: 'Agentes e textos de bug' },
    {
      label: 'Custo da IA',
      value: costUsd !== null ? money(costUsd) : usage ? informed(usage) : estimatedTokens ? tokens(estimatedTokens) : 'Indisponível',
      hint:
        aiRuns === 0
          ? 'Nenhuma execução com IA'
          : [
              unpriced ? `${number.format(unpriced)} sem custo` : 'Na assinatura, é uma estimativa',
              usage && costUsd !== null && `${informed(usage)} informados`,
              usage && reused(usage),
              estimatedTokens && (costUsd !== null || usage) && `${tokens(estimatedTokens)} na IDE`,
              estimatedTokens && 'na IDE, conta só o texto trocado com o aplicativo',
            ]
              .filter(Boolean)
              .join('. '),
    },
  ]
  return (
    <dl className="tiles">
      {tiles.map(({ label, value, hint, goal, below, change }) => (
        <div key={label} className={below ? 'below' : undefined}>
          <dt>{label}</dt>
          <dd className={/^\D+$/.test(value) ? 'text' : undefined}>{value}</dd>
          <dd className="extra">
            <small>{hint}</small>
            {goal}
            {change}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function RunsChart({ days, weekly }: { days: (DayCount & { last?: string })[]; weekly: boolean }) {
  const title = weekly ? 'Execuções de teste por semana' : 'Execuções de teste por dia'
  const label = ({ day, last }: { day: string; last?: string }) =>
    last && last !== day ? `${dayLabel(day)} a ${dayLabel(last)}` : dayLabel(day)
  const [active, setActive] = useState<number | null>(null)
  const total = (day: DayCount) => day.passed + day.failed
  const top = axisTop(Math.max(...days.map(total)))
  const every = days.length <= 7 ? 1 : weekly ? 2 : 5
  const day = active === null ? null : days[active]
  const empty = days.every((item) => total(item) === 0)
  return (
    <section className="chart" aria-label={title}>
      <div className="row">
        <h3>{title}</h3>
        <div className="legend">
          <span>
            <i className="passed" /> Passou
          </span>
          <span>
            <i className="failed" /> Falhou
          </span>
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
                  aria-label={`${label(item)}: ${item.passed} passou, ${item.failed} falhou`}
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
              <div
                className={`tip ${active! > days.length / 2 ? 'left' : ''}`}
                style={{ '--at': (active! + 0.5) / days.length } as CSSProperties}
              >
                <small>{label(day)}</small>
                <span>
                  <i className="passed" /> <strong>{day.passed}</strong> passou
                </span>
                <span>
                  <i className="failed" /> <strong>{day.failed}</strong> falhou
                </span>
              </div>
            )}
          </div>
          <details>
            <summary>
              <ChevronRight size={14} aria-hidden /> Ver em tabela
            </summary>
            <table className="numbers">
              <thead>
                <tr>
                  <th>{weekly ? 'Semana' : 'Dia'}</th>
                  <th>Passou</th>
                  <th>Falhou</th>
                </tr>
              </thead>
              <tbody>
                {days
                  .filter(total)
                  .toReversed()
                  .map((item) => (
                    <tr key={item.day}>
                      <td>{label(item)}</td>
                      <td>{item.passed}</td>
                      <td>{item.failed}</td>
                    </tr>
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

/** Não segue o período: vale a última execução de cada teste, que é como o sistema está agora. */
function ProblemsChart({ problems: { tests, accepted, levels, failing }, openTest }: { problems: ProblemCount; openTest: (id: number) => void }) {
  const max = Math.max(1, ...levels.map(({ count }) => count))
  const none = levels.every(({ count }) => count === 0)
  return (
    <section className="chart" aria-label="Problemas de acessibilidade por gravidade">
      <h3>Problemas de acessibilidade</h3>
      {none ? (
        <p className="hint">Nenhum problema encontrado. Isso não prova que as páginas são acessíveis.</p>
      ) : (
        <ul className="bars">
          {levels.map(({ level, count }) => (
            <li key={level}>
              <span>{PROBLEM_LEVEL_LABEL[level]}</span>
              <span className="track">
                {count > 0 && <i style={{ width: `${(count / max) * 100}%` }} />}
                <strong>{number.format(count)}</strong>
              </span>
            </li>
          ))}
        </ul>
      )}
      <small>
        Na última execução de {tests === 1 ? '1 teste' : `${number.format(tests)} testes`} com esse passo.
        {accepted > 0 && ` Inclui ${number.format(accepted)} ${accepted === 1 ? 'aceito' : 'aceitos'}.`} A verificação automática encontra só
        parte dos problemas.
      </small>
      {failing.length > 0 && (
        <details>
          <summary>
            <ChevronRight size={14} aria-hidden />{' '}
            {failing.length === 1 ? 'Ver o teste com problemas' : `Ver os ${failing.length} testes com problemas`}
          </summary>
          <ul className="links">
            {failing.map(({ id, name }) => (
              <li key={id}>
                <button className="link" onClick={() => openTest(id)}>
                  {name}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

/** Título da Saúde dos testes, para onde o bloco de aprovação leva. */
const HEALTH = 'saude-dos-testes'
type Order = 'falhas' | 'duracao'

function HealthTable({ health, goals, openTest }: { health: TestHealth[]; goals: Goals; openTest: (id: number) => void }) {
  const [shown, setShown] = useState(5)
  const [order, setOrder] = useState<Order>('falhas')
  const limit = goals.unstable
  if (health.length === 0)
    return limit === null ? null : (
      <section className="health" aria-label="Saúde dos testes">
        <h3>Saúde dos testes</h3>
        <p className="hint">Sem execuções para comparar com a meta.</p>
      </section>
    )
  const unstable = health.filter((test) => test.unstable).length
  const sorted = order === 'falhas' ? health : health.toSorted((a, b) => b.averageMs - a.averageMs)
  return (
    <section className="health" aria-label="Saúde dos testes">
      <div className="row">
        <h3 id={HEALTH} tabIndex={-1}>
          Saúde dos testes
        </h3>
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
        {unstable === 0
          ? 'Nenhum teste instável no período.'
          : unstable === 1
            ? '1 teste instável no período.'
            : `${unstable} testes instáveis no período.`}{' '}
        {limit !== null && (
          <>
            {unstableGoal(limit)}{' '}
            <Badge tone={unstable <= limit ? 'ok' : 'aviso'}>{unstable <= limit ? 'Meta atingida' : 'Acima da meta'}</Badge>{' '}
          </>
        )}
        Entram só os testes que ainda estão salvos.
      </p>
      <table>
        <thead>
          <tr>
            <th>Teste</th>
            <th>Falhas</th>
            <th>Taxa de falha</th>
            <th>Duração média</th>
            <th>Situação</th>
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, shown).map(({ id, name, runs, failed, averageMs, unstable }) => (
            <tr key={id}>
              <td>
                <button className="link" onClick={() => openTest(id)}>
                  {name}
                </button>
              </td>
              <td>
                {number.format(failed)} de {number.format(runs)}
              </td>
              <td>
                <i className="meter" style={{ '--part': failed / runs } as CSSProperties} aria-hidden /> {percent.format(failed / runs)}
              </td>
              <td>{duration(Math.round(averageMs))}</td>
              <td>
                <Badge tone={unstable ? 'aviso' : failed === 0 ? 'ok' : 'erro'}>
                  {unstable ? 'Instável' : failed === 0 ? 'Estável' : 'Com falhas'}
                </Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {sorted.length > shown && <button onClick={() => setShown(shown + 20)}>Mostrar mais testes</button>}
    </section>
  )
}

/** A IDE não informa o consumo. Sem preço cadastrado, resta o volume de texto. */
const tokens = (count: number) => `Cerca de ${number.format(count)} tokens`

/** Consumo informado pela conexão, sem estimativa. */
const informed = ({ input, output }: TokenUse) => `${number.format(input + output)} tokens`
const reused = (use: TokenUse) => {
  const share = cachedShare(use)
  return share !== null && `${percent.format(share)} da entrada veio do cache`
}

function runCost({ costUsd, estimatedTokens, usage }: Run): string {
  if (costUsd === null && usage) return informed(usage)
  if (costUsd === null) return estimatedTokens ? tokens(estimatedTokens) : 'Custo indisponível'
  return estimatedTokens ? `Cerca de ${money(costUsd)}` : money(costUsd)
}

/** Quanto cada parte pesou nos pedidos: mostra o que enxugar. */
function ContextDetail({ use: { calls, largest, limit, parts } }: { use: ContextUse }) {
  const sorted = Object.entries(parts)
    .map(([part, total]) => [part, Math.round(total / calls)] as const)
    .filter(([, size]) => size > 0)
    .sort((a, b) => b[1] - a[1])
  const count = (value: number) => value.toLocaleString('pt-BR')
  return (
    <>
      <p>
        {calls === 1 ? '1 pedido' : `${calls} pedidos`} à IA. O maior teve cerca de {count(largest)} tokens, do limite de {count(limit)}.
      </p>
      {sorted.length > 0 && (
        <dl className="context-parts" aria-label="Média de tokens por parte do pedido">
          {sorted.map(([part, size]) => (
            <Fragment key={part}>
              <dt>{part}</dt>
              <dd aria-hidden>
                <progress max={sorted[0]![1]} value={size} />
              </dd>
              <dd>{count(size)}</dd>
            </Fragment>
          ))}
        </dl>
      )}
    </>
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
            <StatusIcon tone={passedOnRetry(run) ? 'aviso' : run.ok ? 'ok' : 'erro'} />
            <span className="title">{run.title}</span>
            <small>{KIND_LABEL[run.kind]}</small>
            <small>{run.ok ? 'Concluído' : 'Falhou'}</small>
            <small>{duration(run.durationMs)}</small>
            <small>{run.kind === 'teste' ? 'Sem IA' : runCost(run)}</small>
            <small>{new Date(run.startedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small>
          </summary>
          <div>
            <p className="hint">
              {[run.connector, run.model, (run.browser || run.device) && placeOf(run), run.network && NETWORK_PHRASE[run.network], attemptsText({ ok: run.ok, attempts: run.attempts ?? 1 }).toLowerCase()].filter(Boolean).join(', ') ||
                'Sem detalhes da conexão'}
            </p>
            {run.message && <p className="error-text">{run.message}</p>}
            {run.usage && (
              <p>
                {[
                  `A conexão informou ${number.format(run.usage.input)} tokens de entrada e ${number.format(run.usage.output)} de saída`,
                  reused(run.usage),
                ]
                  .filter(Boolean)
                  .join('. ')}
                .
              </p>
            )}
            {run.context && <ContextDetail use={run.context} />}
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
