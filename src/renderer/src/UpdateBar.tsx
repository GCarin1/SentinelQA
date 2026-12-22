import { Download, X } from 'lucide-react'
import type { UpdateState } from '../../shared/types'
import { sentinel } from './bridge'

export function UpdateButton({ update }: { update: UpdateState }) {
  return (
    <button
      className="primary"
      disabled={update.status === 'baixando' || update.status === 'instalando'}
      onClick={() => void sentinel.update()}
    >
      <Download size={14} aria-hidden />{' '}
      {update.status === 'baixando' ? `Baixando ${update.percent}%` : update.status === 'instalando' ? 'Instalando' : 'Atualizar'}
    </button>
  )
}

/** Faixa no alto da janela quando há uma versão mais nova. Fica no fluxo: sobre o site testado, ela ficaria escondida. */
export function UpdateBar({ update, later }: { update: UpdateState; later: () => void }) {
  return (
    <div className="top-bar" role="status" aria-label="Atualização">
      <span>
        {update.message ? (
          <span className="error-text">{update.message}</span>
        ) : (
          <>A versão {update.version} do SentinelQA está disponível.</>
        )}
      </span>
      <div className="spacer" />
      <UpdateButton update={update} />
      {(update.status === 'disponivel' || update.status === 'erro') && (
        <button className="icon" aria-label="Depois" title="Depois" onClick={later}>
          <X size={14} aria-hidden />
        </button>
      )}
    </div>
  )
}
