import { ArrowLeft, Bug as BugIcon, CircleDot, FlaskConical, LoaderCircle, Play, Search, Square, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { tagFields, type AppTagsState, type TagEvent } from '../../shared/analytics'
import type { FieldCheck } from '../../shared/response'
import { sentinel } from './bridge'

interface ListProps {
  events: TagEvent[]
  empty: string
  selected: number | null
  select: (id: number | null) => void
  /** Null enquanto há um relato aberto. */
  report: ((event: string, id?: number) => void) | null
}

const time = (at: string) => new Date(at).toLocaleTimeString('pt-BR')
/** O que ajuda a reconhecer o evento sem abrir. */
const hint = ({ params, items }: TagEvent) =>
  [params['value'] && [params['currency'], params['value']].filter(Boolean).join(' '), items.length && `${items.length} ${items.length === 1 ? 'item' : 'itens'}`, params['page_location'] ?? params['screen_class'] ?? params['screen_name']]
    .filter(Boolean)
    .join(', ')

/** Eventos do Google Analytics, com busca. Um nome que não aparece pode virar relato. */
export function TagList({ events, empty, selected, select, report }: ListProps) {
  const [search, setSearch] = useState('')
  const wanted = search.trim()
  const shown = events.filter((event) => [event.name, ...tagFields(event).map(({ value }) => value)].some((text) => text.toLowerCase().includes(wanted.toLowerCase()))).toReversed()
  const missing = /^[A-Za-z][\w-]*$/.test(wanted) && !events.some(({ name }) => name === wanted)
  return (
    <>
      <div className="filters" role="group" aria-label="Filtrar eventos">
        <label className="search">
          <Search size={14} aria-hidden />
          <input type="search" aria-label="Buscar eventos" placeholder="Buscar no nome ou nos valores" value={search} onChange={({ target }) => setSearch(target.value)} />
        </label>
        <small>{wanted ? `${shown.length} de ${events.length}` : events.length === 1 ? '1 evento' : `${events.length} eventos`}</small>
      </div>
      <div className="scroll">
        <table>
          <tbody>
            {shown.map((event) => (
              <tr key={event.id} aria-selected={event.id === selected} onClick={() => select(event.id === selected ? null : event.id)}>
                <td className="tag-time">{time(event.at)}</td>
                <td className="tag-name">
                  <button className="link">{event.name}</button>
                </td>
                <td className="url">{hint(event)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {events.length === 0 && <p className="hint">{empty}</p>}
        {wanted && shown.length === 0 && events.length > 0 && <p className="hint">Nenhum evento com este texto.</p>}
        {missing && (
          <p className="row wrap tag-missing">
            <span>O evento {wanted} não foi enviado.</span>
            <button disabled={!report} title={report ? undefined : 'Salve ou descarte o relato aberto antes de começar outro'} onClick={() => report?.(wanted)}>
              <BugIcon size={14} aria-hidden /> Relatar a falta
            </button>
          </p>
        )}
      </div>
    </>
  )
}

/** Mudam a cada visita ou aparelho, e deixariam o teste falhar sem motivo. */
const VARIES = /^(page_location|page_title|page_referrer|language|screen_resolution|engagement_time_msec|user_id|user\..*|session_id|ga_session_.*|screen_id|previous_.*)$/
/** Um número novo a cada compra: só interessa que ele exista. */
const NEW_EACH_TIME = /^(transaction_id|timestamp|.*_timestamp)$/

interface DetailProps {
  event: TagEvent
  /** A chamada que levou o evento falhou. */
  lost?: boolean
  report: (() => void) | null
  test: (event: string, params: FieldCheck[]) => void
  /** Presente durante uma gravação. */
  record: ((event: string, params: FieldCheck[]) => void) | null
}

const CONSENT = { true: 'permitido', false: 'negado', null: 'não informado' }

export function TagDetail({ event, lost, report, test, record }: DetailProps) {
  const fields = tagFields(event)
  const [chosen, setChosen] = useState(() => new Set(fields.map(({ path }) => path).filter((path) => !VARIES.test(path))))
  const params = () => fields.filter(({ path }) => chosen.has(path)).map(({ path, value }) => ({ path, value: NEW_EACH_TIME.test(path) || !value.trim() ? '*' : value.trim() }))
  const toggle = (path: string) => setChosen((now) => new Set(now.has(path) ? [...now].filter((item) => item !== path) : [...now, path]))
  return (
    <div className="detail scroll" role="region" aria-label={`Evento ${event.name}`}>
      <strong>{event.name}</strong>
      {lost && <p className="error-text">O envio falhou: o evento saiu da página, mas não chegou ao servidor.</p>}
      <p className="hint">
        {[time(event.at), event.property, event.host && (/(^|\.)(google-analytics|analytics\.google)\.com$/.test(event.host) ? null : `enviado a ${event.host}`)].filter(Boolean).join(', ')}
      </p>
      {event.consent && (
        <p className="hint">
          Consentimento: anúncios {CONSENT[`${event.consent.ads}`]}, análise {CONSENT[`${event.consent.analytics}`]}.
        </p>
      )}
      <div className="row wrap">
        {record ? (
          <button className="primary" onClick={() => record(event.name, params())}>
            <CircleDot size={14} aria-hidden /> Conferir na gravação
          </button>
        ) : (
          <button className="primary" title="Salva um teste que espera este evento com os valores marcados" onClick={() => test(event.name, params())}>
            <FlaskConical size={14} aria-hidden /> Criar teste
          </button>
        )}
        <button disabled={!report} title={report ? undefined : 'Salve ou descarte o relato aberto antes de começar outro'} onClick={() => report?.()}>
          <BugIcon size={14} aria-hidden /> Relatar evento
        </button>
      </div>
      {fields.length > 0 ? (
        <>
          <p className="hint">Marque o que o teste deve conferir. O que muda a cada visita já vem desmarcado.</p>
          <ul className="tag-fields">
            {fields.map(({ path, value }) => (
              <li key={path}>
                <label className="check">
                  <input type="checkbox" checked={chosen.has(path)} onChange={() => toggle(path)} />
                  <span>{path}</span>
                </label>
                <code>{value || '(vazio)'}</code>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="hint">Este evento foi enviado sem parâmetros.</p>
      )}
    </div>
  )
}

interface AppProps {
  tags: AppTagsState
  app: string | null
  /** Pode começar agora: conectado e sem outra atividade. */
  ready: boolean
  act: (work: Promise<unknown>) => Promise<unknown>
  test: DetailProps['test']
  report: ListProps['report']
  close: () => void
}

/** Eventos que o aplicativo do celular envia pelo Firebase. */
export function AppTagsPanel({ tags, app, ready, act, test, report, close }: AppProps) {
  const { on, events } = tags
  const [selected, setSelected] = useState<number | null>(null)
  const [starting, setStarting] = useState(false)
  const current = events.find(({ id }) => id === selected)
  if (current)
    return (
      <aside className="report scroll api-panel" aria-label="Evento do Analytics">
        <header className="row">
          <button className="link" onClick={() => setSelected(null)}>
            <ArrowLeft size={14} aria-hidden /> Voltar para a lista
          </button>
        </header>
        <TagDetail key={current.id} event={current} report={report && (() => report(current.name, current.id))} test={test} record={null} />
      </aside>
    )
  return (
    <aside className="report scroll api-panel" aria-label="Tags do Analytics">
      <header className="row">
        <h2>Tags do Analytics</h2>
        <button className="icon" aria-label="Fechar as tags" onClick={close}>
          <X size={16} />
        </button>
      </header>
      {on && (
        <p className="row title" role="status">
          <i className="dot critica running" aria-hidden /> <span>Lendo os eventos</span>
        </p>
      )}
      {!on && !events.length && (
        <p className="hint">Mostra cada evento que o aplicativo envia ao Google Analytics pelo Firebase, com os valores. O aplicativo é fechado e aberto de novo para começar.</p>
      )}
      <div className="row wrap">
        {on ? (
          <button onClick={() => void act(sentinel.androidTagsStop())}>
            <Square size={14} aria-hidden /> Terminar
          </button>
        ) : (
          <button
            className="primary"
            disabled={!ready || !app || starting}
            onClick={() => {
              setStarting(true)
              void act(sentinel.androidTagsStart()).then(() => setStarting(false))
            }}
          >
            {starting ? <LoaderCircle size={15} className="spin" aria-hidden /> : <Play size={15} aria-hidden />} {starting ? 'Abrindo o aplicativo' : events.length ? 'Começar de novo' : 'Começar a ler'}
          </button>
        )}
        {events.length > 0 && (
          <button className="icon" aria-label="Limpar eventos" title="Limpar eventos" onClick={() => void act(sentinel.androidTagsClear())}>
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {(on || events.length > 0) && (
        <div className="logs api-list">
          <TagList
            events={events}
            empty="Nenhum evento ainda. Use o aplicativo ao lado. Se nada aparecer, ele pode não usar o Firebase ou estar com a coleta desligada."
            selected={selected}
            select={setSelected}
            report={report}
          />
        </div>
      )}
    </aside>
  )
}
