import type { ContextLimits } from '../../shared/budget'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { TextSetting } from './TextSetting'

interface Props {
  limits: ContextLimits
  /** Relê as preferências depois de salvar. */
  reload: () => Promise<unknown>
  notify: (notice: Notice) => void
}

/** Teto de cada pedido de IA. O que não cabe sai por relevância. */
export function ContextSettings({ limits, reload, notify }: Props) {
  const field = (id: keyof ContextLimits, label: string) => (
    <TextSetting
      key={`${id} ${limits[id]}`}
      label={label}
      initial={String(limits[id])}
      action="Salvar"
      submit={(value) =>
        sentinel
          .setSettings({ contextLimits: { ...limits, [id]: Number(value.replace(/[.\s]/g, '')) } })

          .then(reload)
          .then(() => notify({ kind: 'ok', text: 'Limite salvo. Vale a partir do próximo agente.' }))
          .catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
      }
    />
  )
  return (
    <div className="connector-group">
      <h3>Limite de cada pedido</h3>
      <p className="hint">
        Em tokens. O agente reenvia o contexto a cada rodada, então um limite maior dá mais informação a ele e custa mais. O que não cabe
        sai pelo que tem menos a ver com o pedido, e o agente avisa o que ficou de fora. A contagem é uma estimativa pelo tamanho do texto.
      </p>
      <div className="context-limits">
        {field('remote', 'Assinatura, API e IDE')}
        {field('local', 'Modelo local')}
      </div>
    </div>
  )
}
