import { useEffect, useRef, useState } from 'react'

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
      className="dialog"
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
