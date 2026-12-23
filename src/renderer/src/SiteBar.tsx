import { ArrowLeft, CircleDot, Crosshair } from 'lucide-react'

interface Props {
  title: string
  /** Há um site aberto. */
  ready: boolean
  /** Espera a pessoa clicar em um elemento. */
  picking: boolean
  busy: boolean
  record: (() => void) | null
  pick: (() => void) | null
  stop: () => void
  back: () => void
  backLabel: string
}

/** Lembra o que a pessoa veio fazer no site e leva de volta ao teste ou às telas. */
export function SiteBar({ title, ready, picking, busy, record, pick, stop, back, backLabel }: Props) {
  return (
    <div className="top-bar" role="region" aria-label="Montagem do teste">
      <strong>{title}</strong>
      <span className="hint" role="status">
        {!ready ? 'Abra o sistema testado para continuar.' : picking ? 'Clique no elemento, no site.' : ''}
      </span>
      <div className="spacer" />
      {picking ? (
        <button onClick={stop}>Cancelar escolha</button>
      ) : (
        <>
          {pick && (
            <button disabled={!ready || busy} onClick={pick}>
              <Crosshair size={14} aria-hidden /> Pegar elemento
            </button>
          )}
          {record && (
            <button disabled={!ready || busy} onClick={record}>
              <CircleDot size={14} aria-hidden /> Gravar daqui
            </button>
          )}
        </>
      )}
      <button onClick={back}>
        <ArrowLeft size={14} aria-hidden /> {backLabel}
      </button>
    </div>
  )
}
