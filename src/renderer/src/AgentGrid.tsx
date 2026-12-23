import { placeOf } from '../../shared/browsers'
import type { AgentState } from '../../shared/types'
import { agentStatus } from './AgentPanel'
import { Badge } from './ui/Badge'

interface Props {
  agents: AgentState[]
  previews: Record<number, string>
  selected: number
  select: (id: number) => void
}

/** Os agentes lado a lado, com a imagem mais recente de cada um. Todos cabem na tela, sem rolar. */
export function AgentGrid({ agents, previews, selected, select }: Props) {
  const columns = Math.ceil(Math.sqrt(agents.length))
  return (
    <div
      className={agents.length > 1 ? 'agent-grid' : 'agent-grid single'}
      style={{
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${Math.ceil(agents.length / columns)}, minmax(0, 1fr))`,
      }}
    >
      {agents.map((agent) => (
        <button key={agent.id} aria-pressed={agent.id === selected} onClick={() => select(agent.id)}>
          <span className="row">
            <span className="who">
              <strong title={agent.title}>{agent.title}</strong>
              <small>
                {placeOf(agent)}, {agent.viewport.width} x {agent.viewport.height}
              </small>
            </span>
            <Badge tone={agentStatus(agent).tone}>{agentStatus(agent).label}</Badge>
          </span>
          {previews[agent.id] ? (
            <img src={previews[agent.id]} alt={`Tela atual: ${agent.title}`} />
          ) : (
            <span className="waiting">{agent.running ? 'Abrindo o navegador' : 'Sem imagem'}</span>
          )}
        </button>
      ))}
    </div>
  )
}
