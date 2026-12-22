import { useEffect, useState } from 'react'
import { SEVERITY_LABEL, type Bug, type Settings } from '../../shared/types'
import { TRACKER_NAME, type TrackerId } from '../../shared/trackers'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { BugForm } from './BugForm'

interface Props {
  selected: number | null
  select: (id: number) => void
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  notify: (notice: Notice | null) => void
}

export function BugsPage({ selected, select, settings, save, notify }: Props) {
  const [bugs, setBugs] = useState<Bug[] | null>(null)
  const [revision, setRevision] = useState(0)
  const [sending, setSending] = useState<TrackerId | null>(null)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const load = () => sentinel.listBugs().then(setBugs).catch(fail)
  const send = async (bug: Bug, target: TrackerId) => {
    const previous = bug.links.findLast((link) => link.target === target)
    if (previous && !confirm(`O bug ${bug.id} já está no ${TRACKER_NAME[target]} (${previous.label}). Criar outro item?`)) return
    setSending(target)
    try {
      const { link, warning } = await sentinel.sendBug(bug.id, target)
      const text = `Bug ${bug.id} criado no ${TRACKER_NAME[target]}: ${link.label}.`
      // Anexo recusado pede ação da pessoa, então o aviso fica até ser fechado.
      notify({ kind: warning && target === 'jira' ? 'erro' : 'ok', text: warning ? `${text} ${warning}` : text })
      await load()
    } catch (error) {
      fail(error)
    } finally {
      setSending(null)
    }
  }

  useEffect(() => {
    void load()
    // A IDE reescreveu o bug: o formulário recomeça com o texto novo.
    return sentinel.on('bugChanged', () => void load().then(() => setRevision((value) => value + 1)))
  }, [])

  if (!bugs) return null
  if (bugs.length === 0) {
    return (
      <div className="empty">
        <h2>Nenhum bug salvo</h2>
        <p>No Navegador, use "Relatar elemento" ou escolha uma requisição no painel Rede.</p>
      </div>
    )
  }
  const bug = bugs.find(({ id }) => id === selected) ?? bugs[0]!

  return (
    <div className="bugs">
      <ul className="bug-list scroll">
        {bugs.map((item) => (
          <li key={item.id}>
            <button aria-current={item.id === bug.id ? 'true' : undefined} onClick={() => select(item.id)}>
              <span>{item.title}</span>
              <small>
                <i className={`dot ${item.severity}`} /> {SEVERITY_LABEL[item.severity]}, bug {item.id},{' '}
                {new Date(item.createdAt).toLocaleDateString('pt-BR')}
              </small>
            </button>
          </li>
        ))}
      </ul>
      <section className="bug-detail scroll" key={`${bug.id}-${revision}`}>
        <Shots bug={bug} />
        <BugForm
          initial={bug}
          evidence={bug.evidence}
          settings={settings}
          save={save}
          ask={(note) => sentinel.askBug(bug.id, note)}
          submit={async ({ title, description, severity }) => {
            await sentinel.updateBug(bug.id, { title, description, severity })
            await load()
            notify({ kind: 'ok', text: `Bug ${bug.id} atualizado.` })
          }}
          submitLabel="Salvar alterações"
          actions={
            <>
              <button
                type="button"
                onClick={() =>
                  sentinel
                    .addIdeTask(`Organize o texto do bug ${bug.id}`, bug.id)
                    .then(() => notify({ kind: 'ok', text: 'Bug na fila da IDE. Na página IDE você copia o pedido para o agente.' }))
                    .catch(fail)
                }
              >
                Enviar para a IDE
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  if (!confirm(`Excluir o bug ${bug.id} e as capturas dele?`)) return
                  sentinel.deleteBug(bug.id).then(load).catch(fail)
                }}
              >
                Excluir
              </button>
            </>
          }
        />
        <div className="exports" role="group" aria-label="Exportar">
          <h3>Exportar</h3>
          <p className="hint">Usa o texto salvo do bug.</p>
          <div className="row wrap">
            <button
              onClick={() =>
                sentinel
                  .exportMarkdown(bug.id)
                  .then((file) => file && notify({ kind: 'ok', text: `Exportado em ${file}` }))
                  .catch(fail)
              }
            >
              Exportar Markdown
            </button>
            <button onClick={() => sentinel.exportObsidian(bug.id).then((file) => notify({ kind: 'ok', text: `Nota criada em ${file}` })).catch(fail)}>
              Enviar para o Obsidian
            </button>
            {(['jira', 'businessmap'] as const).map((target) => (
              <button key={target} disabled={sending !== null} onClick={() => void send(bug, target)}>
                {sending === target ? 'Enviando' : `Enviar para o ${TRACKER_NAME[target]}`}
              </button>
            ))}
          </div>
          {bug.links.map((link) => (
            <p key={link.url}>
              {TRACKER_NAME[link.target]} {link.label}, {new Date(link.createdAt).toLocaleDateString('pt-BR')}
              <button className="link" onClick={() => sentinel.openLink(bug.id, link.url).catch(fail)}>
                Abrir
              </button>
            </p>
          ))}
        </div>
      </section>
    </div>
  )
}

function Shots({ bug }: { bug: Bug }) {
  const [urls, setUrls] = useState<string[]>([])
  useEffect(() => {
    void Promise.all(bug.images.map(({ name }) => sentinel.bugImage(bug.id, name))).then(setUrls, () => setUrls([]))
  }, [bug.id])
  return (
    <div className="shots">
      {urls.map((url, index) => (
        <img key={index} className="shot" src={url} alt={bug.images[index]?.label} />
      ))}
    </div>
  )
}
