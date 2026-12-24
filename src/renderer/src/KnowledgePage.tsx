import { BookOpen, FileUp, PenLine, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import type { Doubt } from '../../shared/doubts'
import type { KnowledgeDoc } from '../../shared/knowledge'
import { replaceRepeated } from './repeated-docs'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { DoubtsPage } from './DoubtsPage'
import { LessonsPage } from './LessonsPage'
import { confirmAction } from './ui/Dialog'
import { EmptyState, Skeleton } from './ui/EmptyState'
import { Views } from './ui/Views'
import { canLeave, setUnsaved } from './unsaved'

const EMPTY = { id: null as number | null, title: '', content: '' }

interface Props {
  showDoubts: boolean
  setShowDoubts: (show: boolean) => void
  notify: (notice: Notice | null) => void
}

export function KnowledgePage({ showDoubts, setShowDoubts, notify }: Props) {
  const [doubts, setDoubts] = useState<Doubt[]>([])
  const [docs, setDocs] = useState<KnowledgeDoc[] | null>(null)
  /** Null mostra o primeiro documento. */
  const [draft, setDraft] = useState<typeof EMPTY | null>(null)
  const [dragging, setDragging] = useState(false)
  const [lessons, setLessons] = useState(false)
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

  useEffect(() => {
    void act(sentinel.listKnowledge())
    void sentinel.listDoubts().then(setDoubts, (error) => notify({ kind: 'erro', text: messageOf(error) }))
  }, [])
  const original = docs?.find(({ id }) => id === draft?.id) ?? EMPTY
  const changed = draft !== null && (draft.title !== original.title || draft.content !== original.content)
  useEffect(() => setUnsaved(changed ? 'a especificação' : null), [changed])
  useEffect(() => () => setUnsaved(null), [])
  const saving = useRef(false)
  const leave = (then: () => void) => void canLeave().then((yes) => yes && then())
  if (!docs) return <Skeleton />

  const open = doubts.filter(({ answer }) => answer === null).length
  const views = (
    <Views
      label="Conhecimento"
      options={['Especificações', open ? `Dúvidas (${open})` : 'Dúvidas', 'Aprendido']}
      active={showDoubts ? 1 : lessons ? 2 : 0}
      change={(index) =>
        leave(() => {
          setDraft((now) => (changed ? null : now))
          setShowDoubts(index === 1)
          setLessons(index === 2)
        })
      }
    />
  )
  if (showDoubts) return <DoubtsPage doubts={doubts} setDoubts={setDoubts} views={views} notify={notify} />
  if (lessons) return <LessonsPage views={views} notify={notify} />

  const showNew = (next: KnowledgeDoc[]) => setDraft(next.find(({ id }) => !docs.some((old) => old.id === id)) ?? draft)
  const importing = (work: Promise<KnowledgeDoc[]>) =>
    work
      .catch((error) => {
        notify({ kind: 'erro', text: messageOf(error) })
        // Numa importação com vários arquivos, os que vieram antes do erro já entraram.
        return sentinel.listKnowledge()
      })
      .then((next) => replaceRepeated(docs, next))
      .then(({ docs: next, imported }) => {
        setDocs(next)
        // Importar não descarta um texto em edição.
        const [first] = imported
        if (!changed && first !== undefined) setDraft(next.find(({ id }) => id === first) ?? null)
      })
      .catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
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
      if (files.length) void importing(sentinel.importKnowledge(files))
    },
  }
  const importButton = (
    <button onClick={() => void importing(sentinel.importKnowledge())}>
      <FileUp size={14} aria-hidden /> Importar arquivos
    </button>
  )

  if (docs.length === 0 && !draft && doubts.length === 0) {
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
          <button onClick={() => setLessons(true)}>Ver o que o agente aprendeu</button>
        </EmptyState>
      </div>
    )
  }
  const doc = draft ?? docs[0] ?? EMPTY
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
          {views}
          <div className="row">
            {importButton}
            <button className="grow" onClick={() => leave(() => setDraft(EMPTY))}>
              <Plus size={14} aria-hidden /> Nova
            </button>
          </div>
        </header>
        <ul className="bug-list scroll">
          {docs.map((item) => (
            <li key={item.id}>
              <button aria-current={item.id === doc.id ? 'true' : undefined} onClick={() => item.id !== doc.id && leave(() => setDraft(item))}>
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
          if (saving.current) return
          saving.current = true
          void act(sentinel.saveKnowledge(doc), (next) => {
            notify({ kind: 'ok', text: 'Especificação salva.' })
            if (doc.id === null) return showNew(next)
            // O que foi escrito durante a gravação continua na tela.
            setDraft((now) => (now && now !== doc ? now : (next.find(({ id }) => id === doc.id) ?? now)))
          }).finally(() => (saving.current = false))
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
            {doc.id === null && docs.length === 0 && doubts.length === 0 && (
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
