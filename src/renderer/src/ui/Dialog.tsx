import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

interface Question {
  title: string
  text: string
  action: string
  /** Texto do botão que não faz nada. */
  cancel?: string
  /** A ação não apaga nada. */
  safe?: boolean
  /** O que a ação afeta, um por linha. */
  items?: string[]
}

let ask: ((question: Question) => Promise<boolean>) | null = null

/**
 * Pergunta antes de uma ação sem volta. Não use na página do navegador: o site é uma camada nativa e cobriria o diálogo.
 */
export const confirmAction = (question: Question): Promise<boolean> => ask?.(question) ?? Promise.resolve(false)

/** Há uma pergunta esperando resposta. */
export const isAsking = (): boolean => document.querySelector('dialog.question[open]') !== null

export function ConfirmHost() {
  const [question, setQuestion] = useState<Question | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const answer = useRef<((yes: boolean) => void) | null>(null)

  useEffect(() => {
    ask = (next) => {
      answer.current?.(false)
      setQuestion(next)
      if (!dialog.current?.open) dialog.current?.showModal()
      return new Promise((resolve) => (answer.current = resolve))
    }
    return () => void (ask = null)
  }, [])

  return (
    <dialog
      ref={dialog}
      className="dialog question"
      aria-labelledby="pergunta"
      onClose={({ currentTarget }) => {
        answer.current?.(currentTarget.returnValue === 'sim')
        answer.current = null
        currentTarget.returnValue = ''
      }}
    >
      <form method="dialog">
        <h2 id="pergunta">{question?.title}</h2>
        <p className="hint">{question?.text}</p>
        {question?.items && (
          <ul className="scroll">
            {question.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
        <div className="row end">
          {/* O foco começa na opção que não perde nada. */}
          <button autoFocus>{question?.cancel ?? 'Cancelar'}</button>
          <button className={question?.safe ? undefined : 'danger solid'} value="sim">
            {question?.action}
          </button>
        </div>
      </form>
    </dialog>
  )
}

/** Janela com conteúdo próprio. Esc e o botão de fechar passam pelo mesmo caminho. */
export function Modal({ title, close, wide, children }: { title: string; close: () => void; wide?: boolean; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog ref={dialog} className={wide ? 'dialog modal wide' : 'dialog modal'} aria-labelledby={id} onClose={close}>
      <h2 id={id}>{title}</h2>
      {children}
    </dialog>
  )
}
