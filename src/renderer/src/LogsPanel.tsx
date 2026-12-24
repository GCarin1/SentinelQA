import { ChevronDown, ChevronUp, FileDown, Gauge, Search, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { failed, hostOf, matchesLog, type ConsoleFilter } from '../../shared/network'
import { NETWORK_OPTIONS } from '../../shared/condition'
import type { NetworkCondition } from '../../shared/preferences'
import type { Simulation } from '../../shared/simulate'
import type { Draft, Settings } from '../../shared/types'
import type { Notice } from './App'
import type { SecurityFinding } from '../../shared/security-rules'
import { TagDetail, TagList } from './TagList'
import type { FieldCheck } from '../../shared/response'
import { SecurityPanel, type OpenReport } from './SecurityPanel'
import { AccessibilityPanel, type Checked } from './AccessibilityPanel'
import { sentinel, useEvent } from './bridge'
import { Counter, NetworkFilters, NetworkRows, useNetworkList } from './NetworkList'
import { pathOf, RequestDetail } from './RequestDetail'

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  /** Endereço da página aberta. */
  url: string
  canReport: boolean
  locked: boolean
  simulations: Simulation[]
  setSimulations: (rules: Simulation[]) => Promise<unknown>
  condition: NetworkCondition
  setCondition: (condition: NetworkCondition) => void
  onDraft: (draft: Draft) => void
  onTest: (id: number) => void
  onSecurityTest: (finding: SecurityFinding) => void
  onTagTest: (event: string, params: FieldCheck[]) => void
  recording: boolean
  notify: (notice: Notice | null) => void
  act: (work: Promise<unknown>) => Promise<unknown>
}

const MIN = 120
const MAX = 520
const fit = (height: number) => Math.min(MAX, Math.max(MIN, Math.round(height)))
const LEVELS: Record<ConsoleFilter, string> = { '': 'Todas as mensagens', error: 'Erros', warning: 'Avisos', info: 'Informações' }
type Tab = 'rede' | 'tags' | 'console' | 'acessibilidade' | 'seguranca'

export function LogsPanel({ settings, save, url, canReport, locked, simulations, setSimulations, condition, setCondition, onDraft, onTest, onSecurityTest, onTagTest, recording, notify, act }: Props) {
  const open = settings.logsOpen
  const [height, setHeight] = useState(fit(settings.logsHeight))
  const drag = useRef<{ y: number; height: number } | null>(null)
  const network = useEvent('network', [])
  const logs = useEvent('console', [])
  const [tab, setTab] = useState<Tab>('rede')
  const tags = useEvent('tags', [])
  const [tag, setTag] = useState<number | null>(null)
  const openTag = tags.find(({ id }) => id === tag)
  const reportTag = canReport ? (event: string, id?: number) => void act(sentinel.reportTag('site', event, id).then(onDraft)) : null
  const [logSearch, setLogSearch] = useState('')
  const list = useNetworkList(network, settings, save)
  const { rows, current, setSearch } = list
  const [checked, setChecked] = useState<Checked | null>(null)
  const [security, setSecurity] = useState<OpenReport | null>(null)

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
        <div className="tabs">
          <button className="tab" aria-pressed={open && tab === 'rede'} onClick={() => show('rede')}>
            Rede <span className={failures > 0 ? 'count bad' : network.length ? 'count' : 'count zero'}>{failures > 0 ? `${failures} com falha` : network.length}</span>
          </button>
          <button className="tab" aria-pressed={open && tab === 'console'} onClick={() => show('console')}>
            Console <span className={errors > 0 ? 'count bad' : logs.length ? 'count' : 'count zero'}>{errors > 0 ? `${errors} com erro` : logs.length}</span>
          </button>
          <button className="tab" aria-pressed={open && tab === 'tags'} onClick={() => show('tags')}>
            Tags <span className={tags.length ? 'count' : 'count zero'}>{tags.length}</span>
          </button>
          <button className="tab" aria-pressed={open && tab === 'acessibilidade'} onClick={() => show('acessibilidade')}>
            Acessibilidade {checked && <span className={checked.issues.length ? 'count bad' : 'count'}>{checked.issues.length}</span>}
          </button>
          <button className="tab" aria-pressed={open && tab === 'seguranca'} onClick={() => show('seguranca')}>
            Segurança {security && <span className={security.findings.length ? 'count bad' : 'count'}>{security.findings.length}</span>}
          </button>
        </div>
        <div className="spacer" />
        <span className={condition === '' ? 'condition' : 'condition on'}>
          <Gauge size={15} aria-hidden />
          <select
            id="condicao-da-rede"
            aria-label="Condição da rede"
            title={locked ? 'Espere o teste ou o agente terminar' : 'Condição da rede do navegador embutido'}
            disabled={locked}
            value={condition}
            onChange={({ target }) => setCondition(target.value as NetworkCondition)}
          >
            {NETWORK_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </span>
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
        {open && (tab === 'rede' || tab === 'tags' || tab === 'console') && (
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
      ) : tab === 'tags' ? (
        <div className="network tags-tab">
          <div className="column">
            <TagList
              events={tags}
              empty="Nenhum evento do Google Analytics ainda. Ele pode levar alguns segundos depois da ação, e o site pode esperar o aceite dos cookies."
              selected={tag}
              select={setTag}
              report={reportTag}
            />
          </div>
          {openTag && (
            <TagDetail
              key={openTag.id}
              event={openTag}
              lost={network.some((entry) => entry.id === openTag.request && failed(entry))}
              report={reportTag && (() => reportTag(openTag.name, openTag.id))}
              test={onTagTest}
              record={recording ? (event, params) => void act(sentinel.recordTag(event, params)) : null}
            />
          )}
        </div>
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
          <NetworkFilters list={list} />
          <div className="network">
            <NetworkRows list={list} empty="Nenhuma requisição ainda." noApi="A página ainda não chamou nenhuma API." />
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
