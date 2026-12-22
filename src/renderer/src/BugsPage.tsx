import { useEffect, useState } from 'react'
import { SEVERITY_LABEL, type Bug, type Settings } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { BugForm } from './BugForm'

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  notify: (notice: Notice | null) => void
}

export function BugsPage({ settings, save, notify }: Props) {
  const [bugs, setBugs] = useState<Bug[] | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [revision, setRevision] = useState(0)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const load = () => sentinel.listBugs().then(setBugs).catch(fail)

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
            <button aria-current={item.id === bug.id ? 'true' : undefined} onClick={() => setSelected(item.id)}>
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
                    .exportMarkdown(bug.id)
                    .then((file) => file && notify({ kind: 'ok', text: `Exportado em ${file}` }))
                    .catch(fail)
                }
              >
                Exportar Markdown
              </button>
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
