import { BROWSER_LABEL } from '../../shared/browsers'
import type { AgentState } from '../../shared/types'
import { agentStatus } from './AgentPanel'
import { Badge } from './ui/Badge'

interface Props {
  agents: AgentState[]
  previews: Record<number, string>
  selected: number
  select: (id: number) => void
}

/** Todos os navegadores externos lado a lado, com a imagem mais recente de cada um. */
export function AgentGrid({ agents, previews, selected, select }: Props) {
  return (
    <div className="agent-grid scroll">
      {agents.map((agent) => (
        <button key={agent.id} aria-pressed={agent.id === selected} onClick={() => select(agent.id)}>
          <span className="row">
            <strong>{BROWSER_LABEL[agent.browser]}</strong>
            <small>
              {agent.viewport.width} x {agent.viewport.height}
            </small>
            <i className="spacer" />
            <Badge tone={agentStatus(agent).tone}>{agentStatus(agent).label}</Badge>
          </span>
          {previews[agent.id] ? (
            <img src={previews[agent.id]} alt={`Tela atual do ${BROWSER_LABEL[agent.browser]}`} />
          ) : (
            <span className="waiting">{agent.running ? 'Abrindo o navegador' : 'Sem imagem'}</span>
          )}
          <span className="goal">{agent.goal}</span>
        </button>
      ))}
    </div>
  )
}
