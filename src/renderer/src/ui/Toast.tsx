import { CircleAlert, CircleCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Notice } from '../App'

/** Aviso flutuante. A altura vai para --toast, e quem precisa abre espaço para ele. */
export function Toast({ notice, close }: { notice: Notice | null; close: () => void }) {
  // O último texto continua na tela enquanto o aviso sai.
  const [last, setLast] = useState(notice)
  const box = useRef<HTMLDivElement>(null)
  if (notice && notice !== last) setLast(notice)

  useEffect(() => {
    document.documentElement.style.setProperty('--toast', notice && box.current ? `${box.current.offsetHeight + 28}px` : '0px')
  }, [notice])

  return (
    <div ref={box} className={`toast ${last?.kind ?? ''}`} data-open={notice !== null} role="status">
      {last?.kind === 'erro' ? <CircleAlert size={16} aria-hidden /> : <CircleCheck size={16} aria-hidden />}
      <span>{last?.text}</span>
      {last?.action && (
        <button
          onClick={() => {
            last.action!.run()
            close()
          }}
        >
          {last.action.label}
        </button>
      )}
      <button className="icon" aria-label="Fechar aviso" onClick={close}>
        <X size={14} />
      </button>
    </div>
  )
}
