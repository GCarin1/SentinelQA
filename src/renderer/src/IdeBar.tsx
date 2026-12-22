import { Copy, LoaderCircle, Plug, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { idePrompt } from '../../shared/ide-model'
import { IDE_CLIENTS, ideName, type IdeRequest } from '../../shared/ide'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { useIde } from './ideState'

/** Uma resposta costuma chegar antes disto. Passado o tempo, a pessoa pode querer desistir. */
const PATIENCE = 4_000
/** Um agente em andamento tem o próprio lugar para acompanhar. A faixa só aparece se a IDE parece ter parado. */
const AGENT_PATIENCE = 3 * 60_000

interface Props {
  notify: (notice: Notice) => void
}

/** Pedidos que dependem da IDE. Fica no fluxo: sobre o site testado, a faixa ficaria escondida. */
export function IdeBar({ notify }: Props) {
  const { requests } = useIde()
  return requests.map((request) => <Waiting key={`${request.id} ${request.state}`} request={request} notify={notify} />)
}

function Waiting({ request: { id, client, state, own, problem }, notify }: Props & { request: IdeRequest }) {
  const [late, setLate] = useState(state === 'espera')
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), own ? PATIENCE : AGENT_PATIENCE)
    return () => clearTimeout(timer)
  }, [])
  if (!late) return null
  const name = ideName(client)
  const opens = IDE_CLIENTS.some((item) => item === client)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  return (
    <div className="top-bar" role="status" aria-label={`Pedido à IDE ${name}`}>
      <LoaderCircle size={14} className="spin" aria-hidden />
      <strong>{state === 'andamento' ? `Com ${name}` : `Esperando ${name}`}</strong>
      <span className={problem ? 'error-text' : 'hint'}>
        {problem ??
          (state === 'espera'
            ? opens
              ? 'O chat abriu com o texto pronto. Confirme lá para o agente começar.'
              : 'Copie o texto e cole no chat do agente.'
            : state === 'entregando'
              ? 'O agente dela termina outro pedido antes deste.'
              : 'O agente está trabalhando no pedido.')}
      </span>
      <div className="spacer" />
      {(state === 'espera' || opens) && (
        <button
          onClick={() =>
            void sentinel
              .getSettings()
              .then(({ ideModels }) => sentinel.copyText(idePrompt(client, ideModels[client])))
              .then(() => notify({ kind: 'ok', text: `Texto copiado. Cole no chat do agente de ${name}.` }), fail)
          }
        >
          <Copy size={14} aria-hidden /> Copiar texto
        </button>
      )}
      {opens && (
        <button onClick={() => void sentinel.reopenIde(id).catch(fail)}>
          <Plug size={14} aria-hidden /> Abrir de novo
        </button>
      )}
      <button onClick={() => void sentinel.cancelIdeRequest(id).catch(fail)}>
        <X size={14} aria-hidden /> Cancelar pedido
      </button>
    </div>
  )
}
