import { BookOpen, FileUp, PenLine, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState, type DragEvent } from 'react'
import type { KnowledgeDoc } from '../../shared/knowledge'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { confirmAction } from './ui/Dialog'
import { EmptyState, Skeleton } from './ui/EmptyState'

const EMPTY = { id: null as number | null, title: '', content: '' }

export function KnowledgePage({ notify }: { notify: (notice: Notice | null) => void }) {
  const [docs, setDocs] = useState<KnowledgeDoc[] | null>(null)
  /** Null mostra o primeiro documento. */
  const [draft, setDraft] = useState<typeof EMPTY | null>(null)
  const [dragging, setDragging] = useState(false)
  const act = (work: Promise<KnowledgeDoc[]>, done?: (next: KnowledgeDoc[]) => void) =>
    work
      .then((next) => {
        setDocs(next)
        done?.(next)
      })
      .catch((error) => {
        notify({ kind: 'erro', text: messageOf(error) })
        // Numa importação com vários arquivos, os que vieram antes do erro já entraram.
        void sentinel.listKnowledge().then(setDocs)
      })

  useEffect(() => void act(sentinel.listKnowledge()), [])
  if (!docs) return <Skeleton />

  const showNew = (next: KnowledgeDoc[]) => setDraft(next.find(({ id }) => !docs.some((old) => old.id === id)) ?? draft)
  const saved = docs.find(({ id }) => id === draft?.id) ?? EMPTY
  // Importar não descarta um texto em edição.
  const imported = draft && (draft.title !== saved.title || draft.content !== saved.content) ? undefined : showNew
  const drop = {
    onDragOver: (event: DragEvent) => {
      event.preventDefault()
      setDragging(true)
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault()
      setDragging(false)
      const files = [...event.dataTransfer.files].map((file) => sentinel.pathOf(file)).filter(Boolean)
      if (files.length) void act(sentinel.importKnowledge(files), imported)
    },
  }
  const importButton = (
    <button onClick={() => act(sentinel.importKnowledge(), imported)}>
      <FileUp size={14} aria-hidden /> Importar arquivos
    </button>
  )

  if (docs.length === 0 && !draft) {
    return (
      <div className={dragging ? 'drop over' : 'drop'} {...drop}>
        <EmptyState
          Icon={BookOpen}
          title="Ensine o seu sistema ao agente"
          text="Regras de negócio, critérios de aceite e contratos de API. O agente lê isto antes de criar testes, junto com a base de práticas que já vem no aplicativo. Arraste arquivos para cá: Word, PDF, Markdown, texto ou OpenAPI."
        >
          {importButton}
          <button className="primary" onClick={() => setDraft(EMPTY)}>
            <PenLine size={14} aria-hidden /> Escrever
          </button>
        </EmptyState>
      </div>
    )
  }
  const doc = draft ?? docs[0]!
  const remove = async (id: number) => {
    const yes = await confirmAction({
      title: 'Excluir esta especificação?',
      text: `"${doc.title}" deixa de ser usada pelo agente. O arquivo original não é apagado.`,
      action: 'Excluir especificação',
    })
    if (yes) await act(sentinel.deleteKnowledge(id), () => setDraft(null))
  }

  return (
    <div className={dragging ? 'bugs drop over' : 'bugs drop'} {...drop}>
      <div className="list-pane">
        <header className="list-head">
          <div className="row">
            <h2>Conhecimento</h2>
            <span className="hint">{docs.length}</span>
          </div>
          <div className="row">
            {importButton}
            <button className="grow" onClick={() => setDraft(EMPTY)}>
              <Plus size={14} aria-hidden /> Nova
            </button>
          </div>
        </header>
        <ul className="bug-list scroll">
          {docs.map((item) => (
            <li key={item.id}>
              <button aria-current={item.id === doc.id ? 'true' : undefined} onClick={() => setDraft(item)}>
                <div>
                  <span>{item.title}</span>
                  <small>{item.content.length.toLocaleString('pt-BR')} caracteres</small>
                </div>
              </button>
            </li>
          ))}
        </ul>
        <p className="hint pad">Arraste arquivos para cá para importar.</p>
      </div>
      <form
        className="bug-detail scroll knowledge"
        onSubmit={(event) => {
          event.preventDefault()
          void act(sentinel.saveKnowledge(doc), (next) => {
            notify({ kind: 'ok', text: 'Especificação salva.' })
            if (doc.id === null) showNew(next)
          })
        }}
      >
        <header className="detail-head">
          <div className="row title">
            <h2>{doc.id === null ? 'Nova especificação' : 'Editar especificação'}</h2>
            <div className="spacer" />
            {doc.id !== null && (
              <button type="button" className="danger" onClick={() => void remove(doc.id!)}>
                <Trash2 size={14} aria-hidden /> Excluir
              </button>
            )}
            {doc.id === null && docs.length === 0 && (
              <button type="button" onClick={() => setDraft(null)}>
                Cancelar
              </button>
            )}
            <button className="primary">Salvar</button>
          </div>
          <p className="hint">
            O agente lê isto antes de criar testes. Um arquivo OpenAPI ou Swagger é resumido por operação ao importar. Do Word entram
            títulos, textos, listas e tabelas, e do PDF, o texto. As imagens ficam de fora.
          </p>
        </header>
        <label>
          Título
          <input value={doc.title} required onChange={({ target }) => setDraft({ ...doc, title: target.value })} />
        </label>
        <label className="grow">
          Conteúdo
          <textarea value={doc.content} required onChange={({ target }) => setDraft({ ...doc, content: target.value })} />
        </label>
      </form>
    </div>
  )
}
