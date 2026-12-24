import { AI_TASKS, TASK_NAME, usualAi } from '../../../shared/task-models'
import { AiSelect, aiName, useConnectors } from '../AiSelect'
import { useIde } from '../ideState'
import type { BlockProps, SearchItem } from './common'

const WORDS: Record<(typeof AI_TASKS)[number], string> = {
  bug: 'organizar texto',
  corrigir: 'correção proposta elemento',
  teste: 'gerar cenários',
  explorar: 'exploratório',
  tarefa: 'executar',
}

/** Uma IA por tarefa. */
export const taskModelsItems: SearchItem[] = AI_TASKS.map((task) => ({ id: `modelo-${task}`, label: TASK_NAME[task], words: `ia modelo por tarefa conexão ${WORDS[task]}` }))

export function TaskModelsBlock({ settings, save, open }: BlockProps) {
  const found = useConnectors()
  const { online } = useIde()
  const { taskModels, ideOnly } = settings
  const usual = usualAi(settings)
  const model = found?.find(({ id }) => id === usual.connector)?.models.find(({ id }) => id === usual.model)
  const name = model && usual.connector !== 'ide' ? aiName({ ...usual, model: model.label }) : aiName(usual)
  const none = found !== null && !online.length && !found.some(({ id, state }) => state === 'pronto' && (!ideOnly || id === 'ide'))
  return (
    <div className="connector-group">
      <h3>Um modelo por tarefa</h3>
      {none ? (
        <div className="row wrap">
          <span>Nenhuma IA conectada.</span>
          <button onClick={() => open('ia')}>Conectar uma IA</button>
        </div>
      ) : (
        <p className="usual-ai">
          A IA de sempre é <strong>{name}</strong>.{' '}
          <button className="link" aria-label="Trocar a IA de sempre" onClick={() => open('ia')}>
            Trocar
          </button>
        </p>
      )}
      <p className="hint">
        Um modelo mais barato costuma bastar para relatar bug. Na hora de usar, você ainda pode trocar.{ideOnly && ' Só a IDE está liberada.'}
      </p>
      <div className="task-models">
        {AI_TASKS.map((task) => (
          <div key={task}>
            <AiSelect
              id={`modelo-${task}`}
              label={TASK_NAME[task]}
              value={taskModels[task]}
              ideOnly={ideOnly}
              usual
              compact
              onChange={(choice) => void save({ taskModels: { ...taskModels, [task]: choice } })}
            />
          </div>
        ))}
      </div>
    </div>
  )
}
