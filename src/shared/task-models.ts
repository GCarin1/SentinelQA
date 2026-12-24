import { CONNECTOR_NAME, type ConnectorId } from './connectors'
import { ideName } from './ide'
import type { AiChoice, Settings } from './types'

/** Tarefas que podem ter uma IA própria. As três do agente têm o nome do modo dele. */
export const AI_TASKS = ['bug', 'corrigir', 'teste', 'explorar', 'tarefa'] as const
export type AiTask = (typeof AI_TASKS)[number]
export const TASK_NAME: Record<AiTask, string> = {
  bug: 'Relatar bug',
  corrigir: 'Corrigir teste',
  teste: 'Agente: criar teste',
  explorar: 'Agente: explorar',
  tarefa: 'Agente: só executar',
}

/** Nulo é a IA de sempre. */
export type TaskModels = Record<AiTask, AiChoice | null>
export const USUAL_MODELS: TaskModels = { bug: null, corrigir: null, teste: null, explorar: null, tarefa: null }

/** Uma conta de assinatura tem um modelo padrão. As outras conexões exigem a escolha. */
export const hasDefaultModel = (id: ConnectorId): boolean => id === 'claude' || id === 'cursor'

export function checkTaskModels(value: TaskModels): TaskModels {
  const check = (choice: AiChoice | null | undefined): AiChoice | null => {
    if (choice === null || choice === undefined) return null
    const { connector, model } = choice
    if (!Object.hasOwn(CONNECTOR_NAME, connector) || typeof model !== 'string' || (!model && !hasDefaultModel(connector))) throw new Error('Modelo da tarefa: escolha uma das opções da lista.')
    return { connector, model }
  }
  return Object.fromEntries(AI_TASKS.map((task) => [task, check(value[task])])) as TaskModels
}

/** A conexão de Configurações. */
export const usualAi = ({ connector, models, ideOnly }: Pick<Settings, 'connector' | 'models' | 'ideOnly'>): AiChoice => {
  const id = ideOnly ? 'ide' : connector
  return { connector: id, model: models[id] }
}

/** A IA de uma tarefa: a dela, ou a de sempre. Uma escolha que não serve continua aqui, para o uso dizer o motivo. */
export const taskAi = (settings: Settings, task: AiTask): AiChoice => settings.taskModels[task] ?? usualAi(settings)

export function aiName({ connector, model }: AiChoice): string {
  if (connector === 'ide') return model ? `${ideName(model)}, na IDE` : 'Agente da IDE'
  const name = CONNECTOR_NAME[connector] ?? connector
  return model ? `${name}, ${model}` : name
}
