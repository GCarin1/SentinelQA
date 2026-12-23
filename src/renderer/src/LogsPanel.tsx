import { ChevronDown, ChevronUp, FileDown, Search, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import {
  failed,
  hostOf,
  isApi,
  matchesFilter,
  matchesLog,
  NO_FILTER,
  STATUS_FILTERS,
  type ConsoleFilter,
  type NetworkFilter,
  type StatusFilter,
} from '../../shared/network'
import type { Simulation } from '../../shared/simulate'
import type { Draft, Settings } from '../../shared/types'
import type { Notice } from './App'
import type { SecurityFinding } from '../../shared/security-rules'
import { SecurityPanel, type OpenReport } from './SecurityPanel'
import { AccessibilityPanel, type Checked } from './AccessibilityPanel'
import { sentinel, useEvent } from './bridge'
import { pathOf, RequestDetail } from './RequestDetail'

function shortUrl(url: string): string {
  if (!URL.canParse(url)) return url
  const { host, pathname, search } = new URL(url)
  return `${host}${pathname}${search}`
}

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  /** Endereço da página aberta. */
  url: string
  canReport: boolean
  locked: boolean
  simulations: Simulation[]
  setSimulations: (rules: Simulation[]) => Promise<unknown>
  onDraft: (draft: Draft) => void
  onTest: (id: number) => void
  onSecurityTest: (finding: SecurityFinding) => void
  notify: (notice: Notice | null) => void
  act: (work: Promise<unknown>) => Promise<unknown>
}

const MIN = 120
const MAX = 520
const fit = (height: number) => Math.min(MAX, Math.max(MIN, Math.round(height)))
const SLOW = [300, 1000, 3000]
const LEVELS: Record<ConsoleFilter, string> = { '': 'Todas as mensagens', error: 'Erros', warning: 'Avisos', info: 'Informações' }
type Tab = 'rede' | 'console' | 'acessibilidade' | 'seguranca'

export function LogsPanel({ settings, save, url, canReport, locked, simulations, setSimulations, onDraft, onTest, onSecurityTest, notify, act }: Props) {
  const open = settings.logsOpen
  const [height, setHeight] = useState(fit(settings.logsHeight))
  const drag = useRef<{ y: number; height: number } | null>(null)
  const network = useEvent('network', [])
  const logs = useEvent('console', [])
  const [tab, setTab] = useState<Tab>('rede')
  // O endereço procurado é do sistema aberto agora. O resto do filtro volta na próxima vez.
  const [search, setSearch] = useState('')
  const [host, setHost] = useState('')
  const [logSearch, setLogSearch] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const [checked, setChecked] = useState<Checked | null>(null)
  const [security, setSecurity] = useState<OpenReport | null>(null)

  const hosts = [...new Set(network.map((entry) => hostOf(entry.url)).filter(Boolean))].sort()
  const methods = [
    ...new Set([...network.map(({ method }) => method), ...(settings.networkFilter.method ? [settings.networkFilter.method] : [])]),
  ].sort()
  const filter: NetworkFilter = { ...settings.networkFilter, host: hosts.includes(host) ? host : '' }
  const rows = network.filter((entry) => matchesFilter(entry, filter, search)).toReversed()
  const current = rows.find((entry) => entry.id === selected)
  const change = (patch: Partial<NetworkFilter>) => void save({ networkFilter: { ...settings.networkFilter, ...patch } })
  const filtering = search !== '' || JSON.stringify(filter) !== JSON.stringify(NO_FILTER)
  const clear = () => {
    setSearch('')
    setHost('')
    change(NO_FILTER)
  }
  useEffect(
    () =>
      sentinel.on('elementAudit', (audit) => {
        setChecked(audit)
        setTab('acessibilidade')
        void save({ logsOpen: true })
      }),
    [],
  )
  const shownLogs = logs.filter((log) => matchesLog(log, settings.consoleFilter, logSearch)).toReversed()

  // Ao trocar de site, a busca anterior esconderia tudo.
  const site = hostOf(url)
  useEffect(() => {
    setSearch('')
    setLogSearch('')
  }, [site])

  const errors = logs.filter((log) => log.level === 'error').length
  const failures = network.filter(failed).length
  const show = (next: Tab) => {
    setTab(next)
    if (!open) void save({ logsOpen: true })
  }
  const handle = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { y: event.clientY, height }
    },
    onPointerMove: (event: PointerEvent) => {
      if (drag.current) setHeight(fit(drag.current.height + drag.current.y - event.clientY))
    },
    onPointerUp: () => {
      drag.current = null
      void save({ logsHeight: height })
    },
    onKeyDown: (event: KeyboardEvent) => {
      const step = { ArrowUp: 24, ArrowDown: -24 }[event.key]
      if (!step) return
      event.preventDefault()
      setHeight(fit(height + step))
      void save({ logsHeight: fit(height + step) })
    },
  }

  return (
    <section className={open ? 'logs' : 'logs closed'} style={open ? { height } : undefined}>
      {open && (
        <div
          className="resize"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Altura do painel"
          aria-valuenow={height}
          aria-valuemin={MIN}
          aria-valuemax={MAX}
          tabIndex={0}
          {...handle}
        />
      )}
      <header>
        <button className="tab" aria-pressed={open && tab === 'rede'} onClick={() => show('rede')}>
          Rede <span className={failures > 0 ? 'count bad' : 'count'}>{failures > 0 ? `${failures} com falha` : network.length}</span>
        </button>
        <button className="tab" aria-pressed={open && tab === 'console'} onClick={() => show('console')}>
          Console <span className={errors > 0 ? 'count bad' : 'count'}>{errors > 0 ? `${errors} com erro` : logs.length}</span>
        </button>
        <button className="tab" aria-pressed={open && tab === 'acessibilidade'} onClick={() => show('acessibilidade')}>
          Acessibilidade {checked && <span className={checked.issues.length ? 'count bad' : 'count'}>{checked.issues.length}</span>}
        </button>
        <button className="tab" aria-pressed={open && tab === 'seguranca'} onClick={() => show('seguranca')}>
          Segurança {security && <span className={security.findings.length ? 'count bad' : 'count'}>{security.findings.length}</span>}
        </button>
        <div className="spacer" />
        {open && tab === 'rede' && (
          <button
            className="icon"
            aria-label="Exportar requisições"
            title="Exportar as requisições listadas em HAR"
            disabled={rows.length === 0}
            onClick={() =>
              void act(
                sentinel
                  .exportHar(rows.map(({ id }) => id).toReversed())
                  .then((file) => file && notify({ kind: 'ok', text: `Requisições salvas em ${file}` })),
              )
            }
          >
            <FileDown size={14} />
          </button>
        )}
        {open && (tab === 'rede' || tab === 'console') && (
          <button className="icon" aria-label="Limpar registros" title="Limpar registros" onClick={() => void sentinel.clearLogs()}>
            <Trash2 size={14} />
          </button>
        )}
        <button
          className="icon"
          aria-expanded={open}
          aria-label={open ? 'Recolher o painel' : 'Abrir o painel'}
          title={open ? 'Recolher o painel' : 'Abrir o painel'}
          onClick={() => void save({ logsOpen: !open })}
        >
          {open ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
      </header>
      {!open ? null : tab === 'acessibilidade' ? (
        <AccessibilityPanel url={url} checked={checked} setChecked={setChecked} canReport={canReport} onDraft={onDraft} act={act} />
      ) : tab === 'seguranca' ? (
        <SecurityPanel url={url} report={security} setReport={setSecurity} canReport={canReport} onDraft={onDraft} onTest={onSecurityTest} act={act} />
      ) : tab === 'console' ? (
        <>
          <div className="filters" role="group" aria-label="Filtrar mensagens">
            <label className="search">
              <Search size={14} aria-hidden />
              <input
                type="search"
                aria-label="Buscar no console"
                placeholder="Buscar no texto ou no arquivo"
                value={logSearch}
                onChange={({ target }) => setLogSearch(target.value)}
              />
            </label>
            <select
              aria-label="Tipo de mensagem"
              value={settings.consoleFilter}
              onChange={({ target }) => void save({ consoleFilter: target.value as ConsoleFilter })}
            >
              {Object.entries(LEVELS).map(([level, label]) => (
                <option key={level} value={level}>
                  {label}
                </option>
              ))}
            </select>
            <Counter shown={shownLogs.length} total={logs.length} />
          </div>
          <ul className="console">
            {shownLogs.map((log) => (
              <li key={log.id} className={log.level}>
                <span>{log.text}</span>
                <small>{log.source}</small>
              </li>
            ))}
            {shownLogs.length === 0 && (
              <li className="hint">{logs.length ? 'Nenhuma mensagem com este filtro.' : 'Nenhuma mensagem no console.'}</li>
            )}
          </ul>
        </>
      ) : (
        <>
          <div className="filters" role="group" aria-label="Filtrar requisições">
            <button
              aria-pressed={filter.api}
              title="Esconde páginas, imagens, estilos, fontes e scripts"
              onClick={() => change({ api: !filter.api })}
            >
              Só APIs
            </button>
            <label className="search">
              <Search size={14} aria-hidden />
              <input
                type="search"
                aria-label="Buscar requisições"
                placeholder="Buscar no endereço"
                value={search}
                onChange={({ target }) => setSearch(target.value)}
              />
            </label>
            <select aria-label="Método" value={filter.method} onChange={({ target }) => change({ method: target.value })}>
              <option value="">Todos os métodos</option>
              {methods.map((method) => (
                <option key={method}>{method}</option>
              ))}
            </select>
            <select aria-label="Status" value={filter.status} onChange={({ target }) => change({ status: target.value as StatusFilter })}>
              {/* Uma chave numérica vem antes das outras em um objeto. */}
              {(['', 'falha', '2', '3', '4', '5', 'sem'] as const).map((status) => (
                <option key={status} value={status}>
                  {STATUS_FILTERS[status]}
                </option>
              ))}
            </select>
            {hosts.length > 1 && (
              <select aria-label="Domínio" value={filter.host} onChange={({ target }) => setHost(target.value)}>
                <option value="">Todos os domínios</option>
                {hosts.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            )}
            <select aria-label="Duração" value={filter.slow} onChange={({ target }) => change({ slow: Number(target.value) })}>
              <option value={0}>Qualquer duração</option>
              {SLOW.map((ms) => (
                <option key={ms} value={ms}>
                  {ms < 1000 ? `${ms} ms ou mais` : `${ms / 1000} s ou mais`}
                </option>
              ))}
            </select>
            <Counter shown={rows.length} total={network.length} />
            {filtering && (
              <button className="icon" aria-label="Limpar filtros" title="Limpar filtros" onClick={clear}>
                <X size={14} />
              </button>
            )}
          </div>
          <div className="network">
            <div className="scroll">
              <table>
                <tbody>
                  {rows.map((entry) => (
                    <tr
                      key={entry.id}
                      className={failed(entry) ? 'failed' : undefined}
                      aria-selected={entry.id === selected}
                      onClick={() => setSelected(entry.id === selected ? null : entry.id)}
                    >
                      <td className="method">{entry.method}</td>
                      <td className="status-code">{entry.status ?? (entry.error ? 'Falhou' : '...')}</td>
                      <td className="url" title={entry.url}>
                        {shortUrl(entry.url)}
                      </td>
                      <td className="kind">{entry.simulated ? 'Simulada' : entry.interrupted ? 'Interrompida' : entry.type}</td>
                      <td className="time">{entry.durationMs === null ? '' : `${entry.durationMs} ms`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length === 0 && (
                <p className="hint">
                  {network.length === 0
                    ? 'Nenhuma requisição ainda.'
                    : filter.api && !network.some(isApi)
                      ? 'A página ainda não chamou nenhuma API.'
                      : 'Nenhuma requisição com estes filtros.'}
                </p>
              )}
            </div>
            {current && (
              <RequestDetail
                key={current.id}
                entry={current}
                real={
                  network.findLast(
                    ({ simulated, method, status, url }) =>
                      !simulated && status !== null && status < 300 && method === current.method && pathOf(url) === pathOf(current.url),
                  )?.id ?? current.id
                }
                canReport={canReport}
                locked={locked}
                onReport={(id) => void act(sentinel.reportRequest(id).then(onDraft))}
                onTest={onTest}
                onCopied={(what) => notify({ kind: 'ok', text: `${what} na área de transferência.` })}
                simulate={(rule) =>
                  void setSimulations([...simulations.filter(({ method, url }) => method !== rule.method || url !== rule.url), rule])
                }
                act={act}
              />
            )}
          </div>
        </>
      )}
    </section>
  )
}

function Counter({ shown, total }: { shown: number; total: number }) {
  return (
    <span className="count" role="status">
      {shown} de {total}
    </span>
  )
}
