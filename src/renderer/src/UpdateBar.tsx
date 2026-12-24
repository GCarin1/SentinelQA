import { Download, RotateCw, ScrollText, X } from 'lucide-react'
import type { UpdateState } from '../../shared/types'
import type { Notice } from './App'
import { canClose } from './unsaved'
import { messageOf, sentinel } from './bridge'

interface ButtonProps {
  update: UpdateState
  notify: (notice: Notice) => void
}

/** O mesmo lugar acompanha a atualização: atualizar, a barra de progresso e reiniciar. */
export function UpdateButton({ update: { status, percent }, notify }: ButtonProps) {
  if (status === 'baixando') {
    return (
      <div
        className="update-progress"
        role="progressbar"
        aria-label="Baixando a atualização"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div style={{ width: `${percent}%` }} />
        <span>Baixando {percent}%</span>
      </div>
    )
  }
  return (
    <button
      className="primary"
      disabled={status === 'instalando'}
      onClick={() => void canClose().then((yes) => (yes ? sentinel.update() : undefined)).catch((error) => notify({ kind: 'erro', text: messageOf(error) }))}
    >
      {status === 'pronta' ? <RotateCw size={14} aria-hidden /> : <Download size={14} aria-hidden />}{' '}
      {status === 'pronta' ? 'Reiniciar para aplicar' : status === 'instalando' ? 'Reiniciando' : 'Atualizar'}
    </button>
  )
}

/** Faixa no alto da janela quando há uma versão mais nova. Fica no fluxo: sobre o site testado, ela ficaria escondida. */
export function UpdateBar({ update, later, notes, notify }: ButtonProps & { later: () => void; notes: () => void }) {
  return (
    <div className="top-bar" role="status" aria-label="Atualização">
      <span>
        {update.message ? (
          <span className="error-text">{update.message}</span>
        ) : (
          <>
            A versão {update.version} do SentinelQA{' '}
            {update.status === 'pronta' ? 'foi baixada. Reinicie agora, ou ela entra quando você fechar o aplicativo.' : 'está disponível.'}
          </>
        )}
      </span>
      <div className="spacer" />
      <button onClick={notes}>
        <ScrollText size={14} aria-hidden /> Novidades
      </button>
      <UpdateButton update={update} notify={notify} />
      {['disponivel', 'pronta', 'erro'].includes(update.status) && (
        <button className="icon" aria-label="Depois" title="Depois" onClick={later}>
          <X size={14} aria-hidden />
        </button>
      )}
    </div>
  )
}
