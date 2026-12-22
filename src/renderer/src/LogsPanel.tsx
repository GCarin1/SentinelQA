import { useEffect, useState } from 'react'
import type { NetworkDetail, NetworkEntry } from '../../shared/types'
import { sentinel, useEvent } from './bridge'

const failed = (entry: NetworkEntry) => entry.error !== null || (entry.status ?? 0) >= 400

function shortUrl(url: string): string {
  const { host, pathname, search } = new URL(url)
  return `${host}${pathname}${search}`
}

export function LogsPanel({ canReport, onReport }: { canReport: boolean; onReport: (id: number) => void }) {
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

  return (
    <section className="logs">
      <header>
        <button className="tab" aria-pressed={tab === 'rede'} onClick={() => setTab('rede')}>
          Rede <span className="count">{network.length}</span>
        </button>
        <button className="tab" aria-pressed={tab === 'console'} onClick={() => setTab('console')}>
          Console <span className="count">{errors > 0 ? `${errors} com erro` : logs.length}</span>
        </button>
        <div className="spacer" />
        {tab === 'rede' && (
          <label className="check">
            <input type="checkbox" checked={onlyFailures} onChange={({ target }) => setOnlyFailures(target.checked)} />
            Só falhas
          </label>
        )}
        <button className="link" onClick={() => void sentinel.clearLogs()}>
          Limpar
        </button>
      </header>
      {tab === 'console' ? (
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
                    <td className="status">{entry.status ?? (entry.error ? 'Falhou' : '...')}</td>
                    <td className="url" title={entry.url}>
                      {shortUrl(entry.url)}
                    </td>
                    <td className="kind">{entry.type}</td>
                    <td className="time">{entry.durationMs === null ? '' : `${entry.durationMs} ms`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <p className="hint">{onlyFailures ? 'Nenhuma requisição com falha.' : 'Nenhuma requisição ainda.'}</p>
            )}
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
