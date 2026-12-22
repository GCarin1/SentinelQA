import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { NetworkDetail, NetworkEntry, Settings } from '../../shared/types'
import { sentinel, useEvent } from './bridge'

const failed = (entry: NetworkEntry) => entry.error !== null || (entry.status ?? 0) >= 400

function shortUrl(url: string): string {
  const { host, pathname, search } = new URL(url)
  return `${host}${pathname}${search}`
}

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  canReport: boolean
  onReport: (id: number) => void
}

const MIN = 120
const MAX = 520
const fit = (height: number) => Math.min(MAX, Math.max(MIN, Math.round(height)))

export function LogsPanel({ settings, save, canReport, onReport }: Props) {
  const open = settings.logsOpen
  const [height, setHeight] = useState(fit(settings.logsHeight))
  const drag = useRef<{ y: number; height: number } | null>(null)
  const network = useEvent('network', [])
  const logs = useEvent('console', [])
  const [tab, setTab] = useState<'rede' | 'console'>('rede')
  const [onlyFailures, setOnlyFailures] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [detail, setDetail] = useState<NetworkDetail | null>(null)

  const current = network.find((entry) => entry.id === selected)
  useEffect(() => {
    let stale = false
    if (selected === null || !current) setDetail(null)
    else void sentinel.requestDetail(selected).then((value) => !stale && setDetail(value))
    return () => {
      stale = true
    }
  }, [selected, current?.status, current?.durationMs])

  const rows = (onlyFailures ? network.filter(failed) : network).toReversed()
  const errors = logs.filter((log) => log.level === 'error').length
  const failures = network.filter(failed).length
  const show = (next: 'rede' | 'console') => {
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
        <div className="spacer" />
        {open && tab === 'rede' && (
          <label className="check">
            <input type="checkbox" checked={onlyFailures} onChange={({ target }) => setOnlyFailures(target.checked)} />
            Só falhas
          </label>
        )}
        {open && (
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
      {!open ? null : tab === 'console' ? (
        <ul className="console">
          {logs.toReversed().map((log) => (
            <li key={log.id} className={log.level}>
              <span>{log.text}</span>
              <small>{log.source}</small>
            </li>
          ))}
          {logs.length === 0 && <li className="hint">Nenhuma mensagem no console.</li>}
        </ul>
      ) : (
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
                    <td className="kind">{entry.type}</td>
                    <td className="time">{entry.durationMs === null ? '' : `${entry.durationMs} ms`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <p className="hint">{onlyFailures ? 'Nenhuma requisição com falha.' : 'Nenhuma requisição ainda.'}</p>}
          </div>
          {detail && (
            <div className="detail scroll">
              <div className="row">
                <strong>
                  {detail.method} {detail.status ?? detail.error}
                </strong>
                <button
                  className="primary"
                  disabled={!canReport}
                  title={canReport ? undefined : 'Salve ou descarte o relato aberto antes de começar outro'}
                  onClick={() => onReport(detail.id)}
                >
                  Relatar requisição
                </button>
              </div>
              {detail.requestBody && <Block title="Enviado" text={detail.requestBody} />}
              {detail.responseBody && <Block title="Resposta" text={detail.responseBody} />}
              <Block
                title="Cabeçalhos da resposta"
                text={Object.entries(detail.responseHeaders)
                  .map(([key, value]) => `${key}: ${value}`)
                  .join('\n')}
              />
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function Block({ title, text }: { title: string; text: string }) {
  if (!text) return null
  return (
    <>
      <h4>{title}</h4>
      <pre>{text}</pre>
    </>
  )
}
