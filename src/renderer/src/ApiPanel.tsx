import { ArrowLeft, Bug as BugIcon, FileDown, FolderDown, LoaderCircle, Play, Square, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { isSystemHost, type AppNetworkState } from '../../shared/android'
import { failed } from '../../shared/network'
import type { Draft, NetworkEntry, Settings } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { NetworkFilters, NetworkRows, shortUrl, useNetworkList } from './NetworkList'
import { RequestDetail } from './RequestDetail'

interface Props {
  network: AppNetworkState
  calls: NetworkEntry[]
  app: string | null
  /** O celular é o emulador do SentinelQA. */
  own: boolean
  /** Pode começar agora: conectado e sem outra atividade. */
  ready: boolean
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  act: (work: Promise<unknown>) => Promise<boolean>
  notify: (notice: Notice | null) => void
  /** Null enquanto há um relato aberto ou o celular está ocupado. */
  report: ((call: number) => void) | null
  close: () => void
}

const SOURCE = { detail: (id: number) => sentinel.androidRequest(id), curl: (id: number) => sentinel.androidCopyCurl(id) }

/** Chamadas de API do aplicativo: escolha dos endereços, lista e detalhe. */
export function ApiPanel({ network, calls, app, own, ready, settings, save, act, notify, report, close }: Props) {
  const { step, hosts, since, problem } = network
  const on = step === 'ligada'
  const chosen = hosts.filter((host) => host.chosen)
  const [tab, setTab] = useState<'chamadas' | 'enderecos' | null>(null)
  const shown = tab ?? (chosen.length || calls.length ? 'chamadas' : 'enderecos')
  const list = useNetworkList(calls, settings, save)
  const { rows, current, setSelected } = list
  const system = hosts.filter(({ host, chosen }) => !chosen && isSystemHost(host))
  const exportHar = () =>
    act(
      sentinel
        .androidExportHar(rows.map(({ id }) => id).toReversed())
        .then((file) => file && notify({ kind: 'ok', text: `Requisições salvas em ${file}` })),
    )
  const started = on || calls.length > 0 || hosts.length > 0

  if (current)
    return (
      <aside className="report scroll api-panel" aria-label="Chamada de API">
        <header className="row">
          <button className="link" onClick={() => setSelected(null)}>
            <ArrowLeft size={14} aria-hidden /> Voltar para a lista
          </button>
        </header>
        <RequestDetail
          key={current.id}
          entry={current}
          source={SOURCE}
          canReport={report !== null}
          onReport={(id) => report?.(id)}
          onCopied={(what) => notify({ kind: 'ok', text: `${what} na área de transferência.` })}
          act={act}
        />
      </aside>
    )
  return (
    <aside className="report scroll api-panel" aria-label="Chamadas de API">
      <header className="row">
        <h2>Chamadas de API</h2>
        <button className="icon" aria-label="Fechar as chamadas" onClick={close}>
          <X size={16} />
        </button>
      </header>
      {on && (
        <p className="row title" role="status">
          <i className="dot critica running" aria-hidden /> <span>Lendo desde {new Date(since!).toLocaleTimeString('pt-BR', { timeStyle: 'short' })}</span>
        </p>
      )}
      {problem && (
        <p className="error-text" role="alert">
          {problem}
        </p>
      )}
      {!started && (
        <p className="hint">
          Mostra o que o aplicativo pede ao servidor e o que recebe de volta. Só os endereços que você escolher são lidos. Os outros passam
          fechados.
        </p>
      )}
      <div className="row wrap">
        {on ? (
          <button onClick={() => void act(sentinel.androidNetworkStop())}>
            <Square size={14} aria-hidden /> Terminar
          </button>
        ) : (
          <button className="primary" disabled={!ready || !app || step === 'ligando'} onClick={() => void act(sentinel.androidNetworkStart())}>
            {step === 'ligando' ? <LoaderCircle size={15} className="spin" aria-hidden /> : <Play size={15} aria-hidden />}{' '}
            {step === 'ligando' ? (own ? 'Preparando o emulador' : 'Preparando o celular') : started ? 'Começar de novo' : 'Começar a ler'}
          </button>
        )}
        {calls.length > 0 && (
          <>
            <button className="icon" aria-label="Exportar chamadas" title="Exportar as chamadas listadas em HAR" disabled={!rows.length} onClick={() => void exportHar()}>
              <FileDown size={15} />
            </button>
            <button className="icon" aria-label="Limpar chamadas" title="Limpar chamadas" onClick={() => void act(sentinel.androidNetworkClear())}>
              <Trash2 size={15} />
            </button>
          </>
        )}
      </div>
      {!own && <Prepare started={on} act={act} notify={notify} />}
      {own && !started && <p className="hint">No emulador, o SentinelQA prepara o certificado sozinho e o retira quando você termina.</p>}
      {started && (
        <>
          <div className="tabs" role="group" aria-label="O que mostrar">
            <button aria-pressed={shown === 'chamadas'} onClick={() => setTab('chamadas')}>
              Chamadas <span className={calls.some(failed) ? 'count bad' : 'count'}>{calls.length}</span>
            </button>
            <button aria-pressed={shown === 'enderecos'} onClick={() => setTab('enderecos')}>
              Endereços{' '}
              <span className="count">
                {chosen.length} de {hosts.length}
              </span>
            </button>
          </div>
          {shown === 'chamadas' ? (
            <div className="logs api-list">
              <NetworkFilters list={list} />
              <NetworkRows
                list={list}
                empty={
                  chosen.length
                    ? 'Nenhuma chamada ainda. Use o aplicativo ao lado.'
                    : 'Escolha em Endereços quais você quer ler.'
                }
                noApi="O aplicativo ainda não chamou nenhuma API."
              />
            </div>
          ) : (
            <Hosts hosts={hosts.filter((host) => !system.includes(host))} system={system} on={on} act={act} />
          )}
        </>
      )}
    </aside>
  )
}

function Hosts({ hosts, system, on, act }: { hosts: AppNetworkState['hosts']; system: AppNetworkState['hosts']; on: boolean; act: Props['act'] }) {
  const line = ({ host, calls, chosen }: AppNetworkState['hosts'][number]) => (
    <li key={host}>
      <label className="check">
        <input type="checkbox" checked={chosen} disabled={!on} onChange={({ target }) => void act(sentinel.androidNetworkChoose(host, target.checked))} />
        <span className="wide">{host}</span>
        <small>{calls === 1 ? '1 conexão' : `${calls} conexões`}</small>
      </label>
    </li>
  )
  return (
    <div className="api-hosts">
      <p className="hint">
        Marque os endereços do sistema que você testa. A escolha fica lembrada para este aplicativo. Todo o celular passa por aqui: um
        endereço também pode ser de outro aplicativo.
      </p>
      <ul>{hosts.map(line)}</ul>
      {!hosts.length && (
        <p className="hint">
          Nada chegou ainda. Use o aplicativo ao lado, ou feche e abra de novo. Aplicativos feitos em Flutter, por exemplo, podem ignorar a
          rede do Android, e as chamadas deles não aparecem.
        </p>
      )}
      {system.length > 0 && (
        <details>
          <summary>Serviços do Google e do Android ({system.length})</summary>
          <ul>{system.map(line)}</ul>
        </details>
      )}
    </div>
  )
}

/** Em um celular, quem aceita o certificado é o aplicativo, na versão de teste. */
function Prepare({ started, act, notify }: { started: boolean; act: Props['act']; notify: Props['notify'] }) {
  return (
    <details open={!started}>
      <summary>Neste celular, a versão de teste precisa de preparo</summary>
      <div className="hint">
        <p>
          O Android só deixa ler o HTTPS de um aplicativo que aceite o certificado do SentinelQA. Envie os arquivos abaixo ao time de
          desenvolvimento, que os inclui na versão de depuração. No emulador do SentinelQA, isso não é preciso.
        </p>
        <button
          onClick={() =>
            void act(sentinel.androidNetworkConfig().then((folder) => folder && notify({ kind: 'ok', text: `Arquivos salvos em ${folder}` })))
          }
        >
          <FolderDown size={15} aria-hidden /> Salvar os arquivos
        </button>
        <p>
          Durante a leitura, o celular usa a internet deste computador. Se o cabo sair, ele fica sem internet até ser ligado aqui de novo.
          Para desfazer sem o SentinelQA: <code>adb shell settings put global http_proxy :0</code>
        </p>
      </div>
    </details>
  )
}

/** No relato, a pessoa escolhe quais chamadas vão junto. */
export function CallPicker({ draft, calls, onChange }: { draft: Draft; calls: NetworkEntry[]; onChange: (draft: Draft) => void }) {
  const [problem, setProblem] = useState('')
  const chosen = new Set(draft.evidence.apis?.map(({ id }) => id))
  const toggle = (id: number) => {
    const next = chosen.has(id) ? [...chosen].filter((item) => item !== id) : [...chosen, id]
    void sentinel.androidDraftCalls(draft.id, next).then(
      (value) => (setProblem(''), onChange(value)),
      (error) => setProblem(messageOf(error)),
    )
  }
  return (
    <details className="api-hosts" open={chosen.size > 0}>
      <summary>
        <BugIcon size={14} aria-hidden /> Chamadas de API no relato ({chosen.size} de {calls.length})
      </summary>
      <p className="hint">Só as marcadas são salvas, com cabeçalhos, corpo e resposta.</p>
      <ul className="scroll">
        {calls.toReversed().map((call) => (
          <li key={call.id}>
            <label className="check">
              <input
                type="checkbox"
                checked={chosen.has(call.id)}
                disabled={!chosen.has(call.id) && chosen.size >= 20}
                onChange={() => toggle(call.id)}
              />
              <span className={failed(call) ? 'wide error-text' : 'wide'}>
                {call.method} {call.status ?? 'Falhou'} {shortUrl(call.url)}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {problem && <p className="error-text">{problem}</p>}
    </details>
  )
}
