import { ChevronRight, Layers, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { passedOnRetry } from '../../shared/history'
import type { TestCase } from '../../shared/steps'
import { checkSuite, GOAL_LABEL, isSuiteGroup, SUITE_GOALS, suiteOf, testsOfSuite, type Suite, type SuiteGoal } from '../../shared/suites'
import { parseTags } from '../../shared/tags'
import type { Settings } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { Badge } from './ui/Badge'
import { confirmAction } from './ui/Dialog'
import { EmptyState } from './ui/EmptyState'
import { canLeave, useUnsaved } from './unsaved'

interface Props {
  tests: TestCase[]
  tags: string[]
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  busy: boolean
  views: ReactNode
  run: (tests: TestCase[]) => Promise<void>
  openTest: (id: number) => void
  notify: (notice: Notice | null) => void
}

interface Form {
  id: string
  name: string
  goal: SuiteGoal
  tags: string
}

/** Conjuntos de testes com um objetivo, formados pelas etiquetas. */
export function SuitesPage({ tests, tags, settings, save, busy, views, run, openTest, notify }: Props) {
  const [form, setForm] = useState<Form | null>(null)
  const { suites, schedule } = settings
  const before = suites.find(({ id }) => id === form?.id)
  useUnsaved('a suíte', form !== null && (form.name !== (before?.name ?? '') || form.tags !== (before?.tags.join(', ') ?? '') || form.goal !== (before?.goal ?? 'regressao')))
  const start = () => setForm({ id: '', name: '', goal: 'regressao', tags: '' })
  const submit = async ({ id, name, goal, tags: text }: Form) => {
    try {
      const suite = checkSuite({ id: id || crypto.randomUUID(), name, goal, tags: [text] }, suites)
      // Grava direto para saber se deu certo: a pasta do projeto pode recusar.
      await sentinel.setSettings({ suites: id ? suites.map((item) => (item.id === id ? suite : item)) : [...suites, suite] })
      await save({})
      setForm(null)
    } catch (error) {
      notify({ kind: 'erro', text: messageOf(error) })
    }
  }
  const remove = async (suite: Suite) => {
    const planned = isSuiteGroup(schedule.feature) && suiteOf(schedule.feature, suites)?.id === suite.id
    const yes = await confirmAction({
      title: `Excluir a suíte "${suite.name}"?`,
      text: planned
        ? 'Os testes continuam. O agendamento que usa esta suíte será desligado.'
        : 'Os testes e as etiquetas deles continuam. Só o conjunto é apagado.',
      action: 'Excluir suíte',
    })
    if (!yes) return
    if (form?.id === suite.id) setForm(null)
    await save({
      suites: suites.filter((item) => item.id !== suite.id),
      ...(planned ? { schedule: { ...schedule, enabled: false, feature: '' } } : {}),
    })
  }
  const matching = form ? testsOfSuite({ tags: parseTags(form.tags) }, tests).length : 0
  return (
    <div className="register">
      <header className="register-head">
        <div className="row">
          <h2>Testes</h2>
          {views}
          <div className="spacer" />
          {(suites.length > 0 || form) && (
            <button className={form ? undefined : 'primary'} disabled={form !== null} onClick={start}>
              <Plus size={14} aria-hidden /> Criar suíte
            </button>
          )}
        </div>
      </header>
      <div className="suites scroll">
        {form && (
          <form
            aria-label={form.id ? 'Editar suíte' : 'Nova suíte'}
            onSubmit={(event) => {
              event.preventDefault()
              void submit(form)
            }}
          >
            <label>
              Nome da suíte
              <input autoFocus maxLength={80} value={form.name} onChange={({ target }) => setForm({ ...form, name: target.value })} />
            </label>
            <label>
              Objetivo
              <select value={form.goal} onChange={({ target }) => setForm({ ...form, goal: target.value as SuiteGoal })}>
                {SUITE_GOALS.map((goal) => (
                  <option key={goal} value={goal}>
                    {GOAL_LABEL[goal]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Etiquetas da suíte
              <input
                list="etiquetas-em-uso"
                placeholder="fumaça, pagamento"
                value={form.tags}
                onChange={({ target }) => setForm({ ...form, tags: target.value })}
              />
            </label>
            <datalist id="etiquetas-em-uso">
              {tags.map((tag) => (
                <option key={tag} value={tag} />
              ))}
            </datalist>
            <p className="hint">
              Entram os testes que têm qualquer uma das etiquetas
              {form.tags.trim() ? `: ${matching === 1 ? '1 teste agora' : `${matching} testes agora`}.` : '.'}
            </p>
            <div className="row wrap">
              <button className="primary">Salvar suíte</button>
              <button type="button" onClick={() => setForm(null)}>
                Cancelar
              </button>
            </div>
          </form>
        )}
        {suites.length === 0 && !form ? (
          <EmptyState
            Icon={Layers}
            title="Nenhuma suíte"
            text="Uma suíte junta testes com um objetivo, como fumaça ou regressão, a partir das etiquetas deles. Você a executa de uma vez ou deixa agendada."
          >
            <button className="primary" onClick={start}>
              Criar suíte
            </button>
          </EmptyState>
        ) : (
          <ul aria-label="Suítes">
            {suites.map((suite) => {
              const items = testsOfSuite(suite, tests)
              const ran = items.filter(({ lastRun }) => lastRun)
              const failed = ran.filter(({ lastRun }) => !lastRun!.ok).length
              return (
                <li key={suite.id}>
                  <div>
                    <strong>{suite.name}</strong>
                    <small>
                      {GOAL_LABEL[suite.goal]}, {items.length === 1 ? '1 teste' : `${items.length} testes`}
                      {schedule.enabled && suiteOf(schedule.feature, suites)?.id === suite.id && ', agendada'}
                    </small>
                    <ul className="tags" aria-label="Etiquetas">
                      {suite.tags.map((tag) => (
                        <li key={tag}>{tag}</li>
                      ))}
                    </ul>
                  </div>
                  {failed > 0 ? (
                    <Badge tone="erro">{failed === 1 ? '1 falhou' : `${failed} falharam`}</Badge>
                  ) : items.length === 0 ? (
                    <Badge tone="aviso">Nenhum teste</Badge>
                  ) : ran.length < items.length ? (
                    <Badge tone="neutro">{ran.length ? `${items.length - ran.length} sem executar` : 'Não executada'}</Badge>
                  ) : (
                    <Badge tone="ok">Passou</Badge>
                  )}
                  <div className="row">
                    <button
                      aria-label={`Executar a suíte ${suite.name}`}
                      disabled={busy || items.length === 0}
                      onClick={() => void run(items)}
                    >
                      <Play size={14} aria-hidden /> Executar
                    </button>
                    <button
                      className="icon"
                      aria-label={`Editar a suíte ${suite.name}`}
                      title="Editar"
                      onClick={() => void canLeave().then((yes) => yes && setForm({ ...suite, tags: suite.tags.join(', ') }))}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      className="icon"
                      aria-label={`Excluir a suíte ${suite.name}`}
                      title="Excluir"
                      onClick={() => void remove(suite)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  {items.length > 0 && (
                    <details>
                      <summary>
                        <ChevronRight size={14} aria-hidden /> Ver os testes
                      </summary>
                      <ul>
                        {items
                          .toSorted((a, b) => Number(a.lastRun?.ok ?? true) - Number(b.lastRun?.ok ?? true))
                          .map((test) => (
                            <li key={test.id}>
                              <button className="link" onClick={() => void canLeave().then((yes) => yes && openTest(test.id))}>
                                {test.name}
                              </button>
                              {test.lastRun ? (
                                <Badge tone={passedOnRetry(test.lastRun) ? 'aviso' : test.lastRun.ok ? 'ok' : 'erro'}>
                                  {passedOnRetry(test.lastRun) ? `Passou na ${test.lastRun.attempts}ª` : test.lastRun.ok ? 'Passou' : 'Falhou'}
                                </Badge>
                              ) : (
                                <Badge tone="neutro">Não executado</Badge>
                              )}
                            </li>
                          ))}
                      </ul>
                    </details>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
