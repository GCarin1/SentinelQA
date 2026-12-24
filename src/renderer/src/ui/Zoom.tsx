import { useRef, type ReactNode } from 'react'

/** Miniatura que abre a imagem inteira, ou um botão com texto, quando recebe `children`. Não use na página do navegador, onde o site cobriria a imagem. */
export function Zoom({ src, alt, className, children }: { src: string; alt: string; className?: string; children?: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        type="button"
        className={children ? className : `zoom ${className ?? ''}`}
        aria-label={children ? undefined : `Ampliar: ${alt}`}
        onClick={() => dialog.current?.showModal()}
      >
        {children ?? <img src={src} alt={alt} />}
      </button>
      <dialog ref={dialog} className="lightbox" aria-label={alt} onClick={() => dialog.current?.close()}>
        {/* Só existe uma imagem com este texto para quem usa leitor de tela. */}
        <img src={src} alt="" />
        <button type="button" autoFocus>
          Fechar imagem
        </button>
      </dialog>
    </>
  )
}
