import { PASS_GOALS, UNSTABLE_GOALS } from '../../../shared/preferences'
import { useEvent } from '../bridge'
import { SelectSetting, type BlockProps, type SearchItem } from './common'
import { whereItApplies } from './StyleBlock'

/** Metas de qualidade. */
export const goalsItems: SearchItem[] = [
  { id: 'meta-aprovacao', label: 'Testes passando, no mínimo', words: 'meta qualidade aprovação porcentagem' },
  { id: 'meta-instaveis', label: 'Testes instáveis, no máximo', words: 'meta qualidade instabilidade' },
]

const NONE = { value: '', label: 'Sem meta' } as const

export function GoalsBlock({ settings: { goals }, save }: BlockProps) {
  const project = useEvent('project', null)
  const pick = (value: number | '') => (value === '' ? null : value)
  return (
    <>
      <h3>Metas</h3>
      <div className="pair">
        <SelectSetting<number | ''>
          id="meta-aprovacao"
          label="Testes passando, no mínimo"
          value={goals.pass ?? ''}
          options={[NONE, ...PASS_GOALS.map((value) => ({ value, label: `${value}%` }))]}
          change={(value) => void save({ goals: { ...goals, pass: pick(value) } })}
        />
        <SelectSetting<number | ''>
          id="meta-instaveis"
          label="Testes instáveis, no máximo"
          value={goals.unstable ?? ''}
          options={[NONE, ...UNSTABLE_GOALS.map((value) => ({ value, label: value === 0 ? 'Nenhum' : String(value) }))]}
          change={(value) => void save({ goals: { ...goals, unstable: pick(value) } })}
        />
      </div>
      <p className="hint">Aparecem na Observabilidade. Uma meta não atingida não impede nada. {whereItApplies(project)}</p>
    </>
  )
}
