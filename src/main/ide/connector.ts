import { IDE_CLIENTS, IDE_PROMPT, ideName, type IdeClientStatus } from '../../shared/ide'
import { estimateTokens } from '../../shared/budget'
import { estimateCost, modelLabel, NO_IDE_MODEL, type IdeModel } from '../../shared/ide-model'
import type { ModelOption } from '../../shared/types'
import type { Connector } from '../agents/connectors'
import type { IdeDesk } from './desk'

/** Endereços que abrem o chat com o texto escrito e esperam a pessoa enviar. */
const OPENERS: Record<string, (text: string) => string> = {
  cursor: (text) => `cursor://anysphere.cursor-deeplink/prompt?text=${text}`,
  vscode: (text) => `vscode://agents/new?prompt=${text}`,
  claude: (text) => `claude-cli://open?q=${text}`,
}

export async function openIde(client: string, openExternal: (url: string) => Promise<void>, ideOnly = false, prompt = IDE_PROMPT): Promise<void> {
  if (ideOnly && client === 'claude') throw new Error('O Claude Code abre em um terminal, e só a IDE está liberada. Copie o texto e cole no chat dele.')
  const address = OPENERS[client]
  if (!address) throw new Error(`O SentinelQA não sabe abrir ${ideName(client)}. Copie o texto e cole no chat do agente.`)
  try {
    await openExternal(address(encodeURIComponent(prompt)))
  } catch {
    throw new Error(`Não foi possível abrir ${ideName(client)}. Abra, copie o texto e cole no chat do agente.`)
  }
}

const REASON: Partial<Record<IdeClientStatus['state'], string>> = { 'nao-instalado': 'não instalado', erro: 'precisa de atenção' }

/** A IDE como uma conexão igual às outras. O "modelo" é a IDE: o protocolo não diz que modelo ela usa. */
export function createIdeConnector(desk: IdeDesk, clients: () => Promise<IdeClientStatus[]>, choice: (client: string) => IdeModel = () => NO_IDE_MODEL): Connector {
  return {
    id: 'ide',
    name: 'IDE',
    online: (client) => desk.state.online.includes(client),
    async status() {
      const found = await clients()
      const models: ModelOption[] = IDE_CLIENTS.map((id) => {
        const mine = found.filter(({ client }) => client === id)
        const connected = mine.some(({ state }) => state === 'conectado')
        const worst = (['erro', 'disponivel'] as const).find((state) => mine.some((item) => item.state === state)) ?? 'nao-instalado'
        const reason = REASON[worst] ?? 'conecte em Configurações'
        return { id, label: `${ideName(id)}, na IDE`, ...(connected ? {} : { unavailable: reason }) }
      })
      const ready = models.some(({ unavailable }) => !unavailable)
      return {
        id: 'ide',
        name: 'IDE',
        state: ready ? 'pronto' : 'nao-instalado',
        detail: ready ? 'Usa o modelo do chat da IDE, ou o que você escolher aqui.' : 'Conecte uma IDE em Configurações.',
        models,
      }
    },
    async ask(prompt, client, signal) {
      if (!client) throw new Error('Escolha qual IDE responde.')
      // Sem as ferramentas do SentinelQA, a IDE abriria e nunca responderia.
      if (!desk.state.online.includes(client) && !(await clients()).some((item) => item.client === client && item.state === 'conectado'))
        throw new Error(`${ideName(client)} não está conectado. Conecte em Configurações, Inteligência artificial.`)
      const wanted = choice(client)
      const text = await desk.ask(client, prompt, signal)
      const [input, output] = [estimateTokens(prompt), estimateTokens(text)]
      return { text, costUsd: estimateCost(input, output, wanted), estimatedTokens: input + output, model: modelLabel(client, wanted) }
    },
  }
}
