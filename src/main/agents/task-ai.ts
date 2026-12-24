import type { ConnectorId } from '../../shared/connectors'
import { aiName, hasDefaultModel } from '../../shared/task-models'
import type { AiChoice, Settings } from '../../shared/types'
import type { Connector } from './connectors'

/** A conexão da escolha, sem trocar por outra. */
export function selectAi({ ideOnly }: Pick<Settings, 'ideOnly'>, connectors: Record<ConnectorId, Connector>, { connector, model }: AiChoice): { connector: Connector; model: string } {
  if (!Object.hasOwn(connectors, connector)) throw new Error('Esta conexão de IA não existe.')
  if (ideOnly && connector !== 'ide') throw new Error('Só a IDE está liberada em Configurações. Escolha uma IDE.')
  return { connector: connectors[connector], model }
}

/** Recusa, com o motivo, uma conexão que não está pronta ou um modelo que ela não tem mais. Nada é enviado à IA. */
export async function confirmReady(connector: Connector, model: string, way: string): Promise<void> {
  if (connector.online?.(model)) return
  const name = aiName({ connector: connector.id, model })
  const status = await connector.status().catch((error: Error) => ({ state: 'incompativel' as const, detail: `Não foi possível verificar: ${error.message}`, models: [] }))
  const found = status.models.find(({ id }) => id === model)
  if (status.state !== 'pronto' || (connector.id === 'ide' && (!found || found.unavailable !== undefined)))
    throw new Error(`${name}, não conectada. ${connector.id === 'ide' ? '' : `${status.detail} `}Conecte de novo ou ${way}.`)
  if (!model && !hasDefaultModel(connector.id)) throw new Error(`Escolha o modelo de ${name} ou ${way}.`)
  // Uma lista vazia é a conexão sem dizer os modelos, e não a falta deste.
  if (model && !found && status.models.length) throw new Error(`${name}: este modelo não está mais disponível. Escolha outro ou ${way}.`)
}
