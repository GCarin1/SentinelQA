import { useEffect, useState } from 'react'
import { handsOff, type AndroidState } from '../../shared/android'
import type { AgentState } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { DeviceMirror } from './DeviceMirror'

interface Props {
  state: AndroidState
  /** Agente escolhido, ou null enquanto a pessoa prepara outro. */
  agent: AgentState | null
  notify: (notice: Notice | null) => void
}

const none = () => {}

/** O celular ao lado da conversa. A pessoa toca nele quando nenhum agente o usa. */
export function AgentPhone({ state, agent, notify }: Props) {
  const [size, setSize] = useState('')
  useEffect(() => {
    void sentinel.androidWatch(true)
    return () => void sentinel.androidWatch(false)
  }, [])
  const connected = state.link === 'conectado'
  const locked = handsOff(state)
  const name = [state.devices.find(({ serial }) => serial === state.serial)?.model, agent?.app ?? state.app?.package]
    .filter(Boolean)
    .join(', ')
  return (
    <div className="agent-phone">
      {connected || state.link === 'caiu' ? (
        <DeviceMirror
          still={null}
          lost={!connected}
          locked={locked ? state.busy : null}
          selected={null}
          select={none}
          stop={none}
          send={(input) => sentinel.androidInput(input).catch((error) => notify({ kind: 'erro', text: messageOf(error) }))}
          onSize={setSize}
        />
      ) : (
        <div className="stage phone">
          <p className="empty" role="status">
            {state.problem ??
              (state.link === 'conectando' ? 'Conectando ao celular' : 'Conecte um celular. A página Aplicativo mostra como.')}
          </p>
        </div>
      )}
      <footer className="statusbar">
        <span>
          {connected && `${name}. ${locked ? 'A imagem não aceita toques agora.' : 'Toque, segure, role e digite direto na imagem.'}`}
        </span>
        <span>{connected && size}</span>
      </footer>
    </div>
  )
}
