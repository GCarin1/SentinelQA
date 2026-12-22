import { useRef } from 'react'

/** Miniatura que abre a imagem inteira. Não use na página do navegador, onde o site cobriria a imagem. */
export function Zoom({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        type="button"
        className={`zoom ${className ?? ''}`}
        aria-label={`Ampliar: ${alt}`}
        onClick={() => dialog.current?.showModal()}
      >
        <img src={src} alt={alt} />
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
