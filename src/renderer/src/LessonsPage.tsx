import { FolderOpen, Lightbulb, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { Lesson } from '../../shared/lessons'
import type { Notice } from './App'
import { messageOf, sentinel, useOnce } from './bridge'
import { canLeave, useUnsaved } from './unsaved'
import { confirmAction } from './ui/Dialog'
import { EmptyState, Skeleton } from './ui/EmptyState'

const EMPTY = { file: null as string | null, title: '', content: '' }

interface Props {
  /** Botões que alternam entre as partes do conhecimento. */
  views: ReactNode
  notify: (notice: Notice | null) => void
}

/** O que o agente aprendeu com o uso. A pessoa corrige, apaga e acrescenta. */
export function LessonsPage({ views, notify }: Props) {
  const [lessons, setLessons] = useState<Lesson[] | null>(null)
  /** Null mostra a primeira anotação. */
  const [draft, setDraft] = useState<typeof EMPTY | null>(null)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const refresh = () => sentinel.listLessons().then(setLessons, fail)
  useEffect(() => {
    void refresh()
    // Quem editou os arquivos por fora vê a mudança ao voltar para a janela.
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])
  const original = lessons?.find(({ file }) => file === draft?.file) ?? EMPTY
  useUnsaved('o aprendizado', draft !== null && (draft.title !== original.title || draft.content !== original.content))
  const once = useOnce()
  const leave = (then: () => void) => void canLeave().then((yes) => yes && then())
  if (!lessons) return <Skeleton />

  const lesson = draft ?? lessons[0] ?? EMPTY
  const saved = lessons.find(({ file }) => file === lesson.file)
  const save = async () => {
    try {
      const file = await sentinel.saveLesson(lesson)
      const next = await sentinel.listLessons()
      setLessons(next)
      setDraft(next.find((item) => item.file === file) ?? null)
      notify({ kind: 'ok', text: 'Aprendizado salvo.' })
    } catch (error) {
      fail(error)
    }
  }
  const remove = async (file: string) => {
    const yes = await confirmAction({
      title: 'Excluir este aprendizado?',
      text: `"${lesson.title}" sai da pasta e deixa de ser usado pelo agente.`,
      action: 'Excluir aprendizado',
    })
    if (!yes) return
    await sentinel.deleteLesson(file).then((next) => {
      setLessons(next)
      setDraft(null)
    }, fail)
  }

  return (
    <div className="bugs">
      <div className="list-pane">
        <header className="list-head">
          <div className="row">
            <h2>Aprendizados</h2>
            <span className="hint">{lessons.length}</span>
          </div>
          {views}
          <div className="row">
            <button onClick={() => void sentinel.openLessons().catch(fail)}>
              <FolderOpen size={14} aria-hidden /> Abrir pasta
            </button>
            <button className="grow" onClick={() => leave(() => setDraft(EMPTY))}>
              <Plus size={14} aria-hidden /> Novo
            </button>
          </div>
        </header>
        <ul className="bug-list scroll">
          {lessons.map((item) => (
            <li key={item.file}>
              <button aria-current={item.file === lesson.file ? 'true' : undefined} onClick={() => item.file !== lesson.file && leave(() => setDraft(item))}>
                <div>
                  <span>{item.title}</span>
                  <small>{[item.origin === 'agente' ? 'Anotado pelo agente' : 'Seu', item.place].filter(Boolean).join(', ')}</small>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {lessons.length === 0 && !draft ? (
        <EmptyState
          Icon={Lightbulb}
          title="Nada aprendido ainda"
          text="Quando um agente comprova algo que poupa trabalho depois, como um caminho, uma regra ou um campo obrigatório, ele anota aqui e usa nos próximos pedidos. Você também pode escrever o que ele deve saber."
        />
      ) : (
        <form
          className="bug-detail scroll knowledge"
          onSubmit={(event) => {
            event.preventDefault()
            once(save)
          }}
        >
          <header className="detail-head">
            <div className="row title">
              <h2>{lesson.file === null ? 'Novo aprendizado' : 'Editar aprendizado'}</h2>
              <div className="spacer" />
              {lesson.file !== null && (
                <button type="button" className="danger" onClick={() => void remove(lesson.file!)}>
                  <Trash2 size={14} aria-hidden /> Excluir
                </button>
              )}
              <button className="primary">Salvar</button>
            </div>
            <p className="hint">
              {saved?.origin === 'agente'
                ? 'Anotado pelo agente. Ao alterar, o texto passa a ser seu, e ele não o modifica mais.'
                : 'Vale como orientação sua. O agente lê e não altera.'}{' '}
              Não escreva senhas aqui: use os dados, na página Testes.
            </p>
          </header>
          <label>
            Título
            <input value={lesson.title} required onChange={({ target }) => setDraft({ ...lesson, title: target.value })} />
          </label>
          <label className="grow">
            Conteúdo
            <textarea value={lesson.content} required onChange={({ target }) => setDraft({ ...lesson, content: target.value })} />
          </label>
        </form>
      )}
    </div>
  )
}
