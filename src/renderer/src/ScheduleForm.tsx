import { ChevronRight } from 'lucide-react'
import { isSuiteGroup, suiteGroup, type Suite } from '../../shared/suites'
import { nextRun, type Schedule } from '../../shared/schedule'

const DAYS = [
  { id: 1, short: 'Seg', label: 'Segunda' },
  { id: 2, short: 'Ter', label: 'Terça' },
  { id: 3, short: 'Qua', label: 'Quarta' },
  { id: 4, short: 'Qui', label: 'Quinta' },
  { id: 5, short: 'Sex', label: 'Sexta' },
  { id: 6, short: 'Sáb', label: 'Sábado' },
  { id: 0, short: 'Dom', label: 'Domingo' },
]

interface Props {
  schedule: Schedule
  features: string[]
  tags: string[]
  suites: Suite[]
  embedded: boolean
  save: (schedule: Schedule) => void
}

export function ScheduleForm({ schedule, features, tags, suites, embedded, save }: Props) {
  const { enabled, time, days, feature } = schedule
  const next = nextRun(schedule, new Date())
  const summary = !enabled
    ? 'desligado'
    : next
      ? next.toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      : 'escolha dia e horário'
  return (
    <details className="schedule">
      <summary>
        <ChevronRight size={14} aria-hidden /> <span>Agendamento: {summary}</span>
      </summary>
      <label className="check">
        <input type="checkbox" checked={enabled} onChange={({ target }) => save({ ...schedule, enabled: target.checked })} />
        Executar nestes dias
      </label>
      <div className="days" role="group" aria-label="Dias">
        {DAYS.map(({ id, short, label }) => (
          <button
            key={id}
            type="button"
            aria-label={label}
            aria-pressed={days.includes(id)}
            onClick={() => save({ ...schedule, days: days.includes(id) ? days.filter((day) => day !== id) : [...days, id] })}
          >
            {short}
          </button>
        ))}
      </div>
      <label>
        Horário
        <input type="time" value={time} onChange={({ target }) => target.value && save({ ...schedule, time: target.value })} />
      </label>
      <label>
        Testes agendados
        <select value={feature} onChange={({ target }) => save({ ...schedule, feature: target.value })}>
          <option value="">Todos</option>
          {suites.map((suite) => (
            <option key={suite.id} value={suiteGroup(suite)}>
              Suíte {suite.name}
            </option>
          ))}
          {[...new Set([...tags.map((tag) => `@${tag}`), ...features, ...(feature && !isSuiteGroup(feature) ? [feature] : [])])].map(
            (name) => (
              <option key={name} value={name}>
                {name.startsWith('@') ? `Etiqueta ${name.slice(1)}` : name}
              </option>
            ),
          )}
        </select>
      </label>
      <p className="hint">
        Funciona com o SentinelQA aberto e usa o navegador escolhido acima.
        {embedded && ' O embutido sai da página em que você estiver: prefira outro navegador.'}
      </p>
    </details>
  )
}
