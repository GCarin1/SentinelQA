import { useEffect, useState, type ReactNode } from 'react'
import type { SecretId } from '../../shared/connectors'
import { TRACKER_NAME, type BoardPlaces, type TrackerId } from '../../shared/trackers'
import type { ModelOption, Settings } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { TextSetting } from './TextSetting'
import { Badge } from './ui/Badge'

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  keys: SecretId[]
  setKey: (id: SecretId, key: string) => Promise<unknown>
  reloadKeys: () => Promise<unknown>
  reloadSettings: () => Promise<unknown>
  notify: (notice: Notice | null) => void
  /** O que vem antes da exportação. */
  before?: ReactNode
}

export function TrackerSettings(props: Props) {
  const { settings, reloadSettings, notify } = props
  return (
    <section className="wide">
      <h2>Bugs</h2>
      {props.before}
      <h3>Exportação de bugs</h3>
      <p className="hint">Os tokens ficam criptografados pelo sistema operacional e são apagados se o site ou a conta mudar.</p>
      <div className="cards">
        <JiraCard {...props} />
        <BusinessmapCard {...props} />
        <div className="connector" role="group" aria-label="Obsidian">
          <strong>Obsidian</strong>
          <Badge tone={settings.vault ? 'ok' : 'neutro'}>{settings.vault ? 'Configurado' : 'Falta o cofre'}</Badge>
          <p className="hint">{settings.vault || 'Escolha a pasta que você abre no Obsidian. As notas ficam na subpasta SentinelQA.'}</p>
          <button
            onClick={() =>
              sentinel
                .chooseVault()
                .then(reloadSettings)
                .then(() => notify(null))
                .catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
            }
          >
            Escolher cofre
          </button>
        </div>
      </div>
    </section>
  )
}

/** Busca as opções na ferramenta. Uma resposta antiga não cobre a de uma escolha mais nova. */
function useOptions<T>(enabled: boolean, load: () => Promise<T>, deps: unknown[]): { data: T | null; error: string | null } {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null })
  useEffect(() => {
    let current = true
    setState({ data: null, error: null })
    if (enabled) {
      load().then(
        (data) => current && setState({ data, error: null }),
        (error) => current && setState({ data: null, error: messageOf(error) }),
      )
    }
    return () => {
      current = false
    }
  }, [enabled, ...deps])
  return state
}

function Pick({
  label,
  value,
  options,
  change,
}: {
  label: string
  value: string
  options: ModelOption[] | null
  change: (id: string) => void
}) {
  return (
    <label>
      {label}
      <select value={options ? value : ''} disabled={!options} onChange={({ target }) => change(target.value)}>
        <option value="" disabled>
          {options ? 'Escolha' : 'Buscando'}
        </option>
        {options?.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
        {options && value && !options.some(({ id }) => id === value) && <option value={value}>Opção não encontrada</option>}
      </select>
    </label>
  )
}

function Secret({ id, label, keys, setKey }: { id: TrackerId; label: string } & Pick<Props, 'keys' | 'setKey'>) {
  if (!keys.includes(id)) return <TextSetting label={label} secret initial="" action="Guardar" submit={(value) => setKey(id, value)} />
  return (
    <div className="row">
      <span className="hint">{label} no cofre do sistema.</span>
      <button onClick={() => void setKey(id, '')}>Apagar</button>
    </div>
  )
}

function State({ id, saved, ready, error }: { id: TrackerId; saved: boolean; ready: boolean; error: string | null }) {
  const text = error ? 'Precisa de atenção' : ready ? 'Configurado' : saved ? 'Falta escolher o destino' : 'Não configurado'
  return (
    <>
      <strong>{TRACKER_NAME[id]}</strong>
      <Badge tone={error ? 'aviso' : ready ? 'ok' : saved ? 'aviso' : 'neutro'}>{text}</Badge>
      {error && <p className="error-text">{error}</p>}
    </>
  )
}

function JiraCard({ settings, save, keys, setKey, reloadKeys }: Props) {
  const { jira } = settings
  const saved = keys.includes('jira') && !!jira.site && !!jira.email
  const projects = useOptions(saved, () => sentinel.jiraProjects(), [jira.site, jira.email])
  const types = useOptions(saved && !!projects.data && !!jira.project, () => sentinel.jiraTypes(jira.project), [
    jira.site,
    jira.email,
    jira.project,
  ])
  const set = (patch: Partial<Settings['jira']>) => save({ jira: { ...jira, ...patch } })

  // Sem escolha feita, o tipo "Bug" do projeto é o palpite mais útil.
  useEffect(() => {
    if (jira.issueType || !types.data) return
    const bug = types.data.find(({ label }) => /^(bug|erro|defeito|falha)/i.test(label))
    if (bug) void set({ issueType: bug.id })
  }, [types.data])

  return (
    <div className="connector" role="group" aria-label="Jira">
      <State id="jira" saved={saved} ready={saved && !!jira.project && !!jira.issueType} error={projects.error ?? types.error} />
      <TextSetting
        key={jira.site}
        label="Site do Jira"
        placeholder="empresa.atlassian.net"
        initial={jira.site}
        action="Usar site"
        submit={(site) => set({ site, project: '', issueType: '' }).then(reloadKeys)}
      />
      <TextSetting
        key={`e ${jira.email}`}
        label="E-mail da conta"
        initial={jira.email}
        action="Usar e-mail"
        submit={(email) => set({ email }).then(reloadKeys)}
      />
      <Secret id="jira" label="Token de API" keys={keys} setKey={setKey} />
      {saved && !projects.error && (
        <>
          <Pick label="Projeto" value={jira.project} options={projects.data} change={(project) => void set({ project, issueType: '' })} />
          {jira.project && !types.error && (
            <Pick label="Tipo de item" value={jira.issueType} options={types.data} change={(issueType) => void set({ issueType })} />
          )}
        </>
      )}
      {!keys.includes('jira') && <p className="hint">Crie o token em id.atlassian.com, em Segurança, Tokens de API.</p>}
    </div>
  )
}

function BusinessmapCard({ settings, save, keys, setKey, reloadKeys }: Props) {
  const { businessmap: map } = settings
  const saved = keys.includes('businessmap') && !!map.site
  const boards = useOptions(saved, () => sentinel.boards(), [map.site])
  const places = useOptions<BoardPlaces>(saved && !!boards.data && !!map.board, () => sentinel.boardPlaces(map.board), [
    map.site,
    map.board,
  ])
  const set = (patch: Partial<Settings['businessmap']>) => save({ businessmap: { ...map, ...patch } })
  // Cada fluxo do quadro tem as próprias raias.
  const lanesOf = (column: string) => {
    const workflow = places.data?.columns.find(({ id }) => id === column)?.workflow
    return places.data?.lanes.filter((lane) => lane.workflow === workflow) ?? []
  }

  return (
    <div className="connector" role="group" aria-label="Businessmap">
      <State
        id="businessmap"
        saved={saved}
        ready={saved && !!map.board && !!map.column && !!map.lane}
        error={boards.error ?? places.error}
      />
      <TextSetting
        key={map.site}
        label="Site do Businessmap"
        placeholder="empresa.kanbanize.com"
        initial={map.site}
        action="Usar site"
        submit={(site) => save({ businessmap: { site, board: '', column: '', lane: '' } }).then(reloadKeys)}
      />
      <Secret id="businessmap" label="Chave de API" keys={keys} setKey={setKey} />
      {saved && !boards.error && (
        <>
          <Pick label="Quadro" value={map.board} options={boards.data} change={(board) => void set({ board, column: '', lane: '' })} />
          {map.board && !places.error && (
            <Pick
              label="Coluna"
              value={map.column}
              options={places.data?.columns ?? null}
              change={(column) => {
                const lanes = lanesOf(column)
                const lane = lanes.some(({ id }) => id === map.lane) ? map.lane : lanes.length === 1 ? lanes[0]!.id : ''
                void set({ column, lane })
              }}
            />
          )}
          {map.column && places.data && (
            <Pick label="Raia" value={map.lane} options={lanesOf(map.column)} change={(lane) => void set({ lane })} />
          )}
        </>
      )}
      {!keys.includes('businessmap') && <p className="hint">A chave fica no Businessmap, no menu da sua conta, em API.</p>}
    </div>
  )
}
