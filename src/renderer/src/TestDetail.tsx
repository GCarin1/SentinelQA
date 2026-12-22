import {
  Bug as BugIcon,
  ChevronRight,
  Code,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  ListOrdered,
  Pencil,
  Play,
  Sparkles,
  Square,
  Tag,
  Trash2,
  Wrench,
} from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { BROWSER_LABEL } from '../../shared/browsers'
import { CONNECTOR_NAME } from '../../shared/connectors'
import { dataNames, secretColumns, withoutSecrets } from '../../shared/data'
import { expandStep, findMethod, type Method } from '../../shared/methods'
import type { PastRun } from '../../shared/history'
import { describeStep, gherkinLines, scenarioKeyword, toPlaywright, type Step, type TestCase, type UseStep } from '../../shared/steps'
import type { Bug, Repair } from '../../shared/types'
import { messageOf, sentinel } from './bridge'
import { ScreenChanges } from './ScreenChanges'
import { StepEditor } from './StepEditor'
import { TestHistory } from './TestHistory'
import { testStatus, type Props as PageProps } from './TestsPage'
import { Badge, StatusIcon } from './ui/Badge'
import { confirmAction } from './ui/Dialog'
import { GherkinLine } from './ui/Gherkin'
import { Menu, MenuItem } from './ui/Menu'
import { Zoom } from './ui/Zoom'

interface Props extends Pick<PageProps, 'progress' | 'settings' | 'notify'> {
  test: TestCase
  methods: Method[]
  history: PastRun[]
  /** Bugs já relatados a partir deste teste. */
  bugs: Bug[]
  /** Há um relato aberto, deste ou de outro teste. */
  reporting: boolean
  report: () => Promise<void>
  openBug: (id: number) => void
  reload: () => Promise<void>
  replace: (test: TestCase) => void
  /** Relê a lista e mostra outro teste. */
  open: (id: number) => Promise<void>
}

export function TestDetail({
  test,
  methods,
  history,
  bugs,
  reporting,
  report,
  openBug,
  progress,
  settings,
  notify,
  reload,
  replace,
  open,
}: Props) {
  const [showCode, setShowCode] = useState(false)
  const [editing, setEditing] = useState<{ feature: string; name: string } | null>(null)
  const [tagging, setTagging] = useState<string | null>(null)
  const [editingSteps, setEditingSteps] = useState(false)
  const [repair, setRepair] = useState<Repair | null>(null)
  const [repairing, setRepairing] = useState(false)
  const current = progress.find(({ testId }) => testId === test.id)
  const running = current !== undefined && !repairing
  const busy = current !== undefined || repairing
  const { lastRun, examples } = test
  const names = dataNames(settings.environments)
  const hidden = secretColumns(test)
  const failedStep = lastRun && !lastRun.ok ? lastRun.failedStep : null
  const outer = failedStep === null ? undefined : test.steps[failedStep]
  /** O passo que falhou, mesmo quando ele está dentro de um método. */
  const failed = outer?.action === 'usar' ? findMethod(methods, outer.method)?.steps[lastRun?.failedPart ?? -1] : outer
  const state = testStatus(test, running)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const remove = async () => {
    const yes = await confirmAction({
      title: 'Excluir este teste?',
      text: `"${test.name}" e a captura e o vídeo da falha dele serão apagados deste computador.`,
      action: 'Excluir teste',
    })
    if (yes) await sentinel.deleteTest(test.id).then(reload).catch(fail)
  }

  return (
    <section className="bug-detail scroll">
      <header className="detail-head">
        {editing ? (
          <form
            className="bug-form"
            onSubmit={(event) => {
              event.preventDefault()
              sentinel
                .renameTest(test.id, editing.feature, editing.name)
                .then((next) => {
                  replace(next)
                  setEditing(null)
                })
                .catch(fail)
            }}
          >
            <label>
              Funcionalidade
              <input value={editing.feature} onChange={({ target }) => setEditing({ ...editing, feature: target.value })} />
            </label>
            <label>
              Cenário
              <input value={editing.name} onChange={({ target }) => setEditing({ ...editing, name: target.value })} />
            </label>
            <div className="row wrap">
              <button className="primary">Salvar nome</button>
              <button type="button" onClick={() => setEditing(null)}>
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <div>
            <div className="row title">
              <h2>{test.name}</h2>
              <Badge tone={state.tone}>{state.label}</Badge>
            </div>
            <p className="hint">
              {test.feature}
              {test.viewport && `, ${test.viewport.width} x ${test.viewport.height}`}
              {lastRun &&
                `, última execução em ${new Date(lastRun.startedAt).toLocaleString('pt-BR')} no ${BROWSER_LABEL[lastRun.browser]}${lastRun.environment ? `, em ${lastRun.environment}` : ''} (${(lastRun.durationMs / 1000).toFixed(1)} s)`}
            </p>
            {tagging !== null ? (
              <form
                className="row wrap tagging"
                onSubmit={(event) => {
                  event.preventDefault()
                  sentinel
                    .setTags([test.id], [tagging])
                    .then((list) => {
                      replace(list.find(({ id }) => id === test.id) ?? test)
                      setTagging(null)
                    })
                    .catch(fail)
                }}
              >
                <input
                  autoFocus
                  aria-label="Etiquetas"
                  placeholder="fumaça, regressão"
                  value={tagging}
                  onChange={({ target }) => setTagging(target.value)}
                />
                <button className="primary">Salvar etiquetas</button>
                <button type="button" onClick={() => setTagging(null)}>
                  Cancelar
                </button>
              </form>
            ) : (
              (test.tags?.length ?? 0) > 0 && (
                <ul className="tags" aria-label="Etiquetas">
                  {test.tags!.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              )
            )}
          </div>
        )}
        <div className="row wrap">
          {running ? (
            <button onClick={() => void sentinel.stopTest(test.id)}>
              <Square size={13} aria-hidden /> Interromper
            </button>
          ) : (
            <button
              className="primary"
              disabled={busy || editingSteps}
              onClick={() => {
                setRepair(null)
                sentinel.runTest(test.id).then(replace).catch(fail)
              }}
            >
              <Play size={14} aria-hidden /> Executar
            </button>
          )}
          <button disabled={busy || editingSteps} onClick={() => setEditingSteps(true)}>
            <ListOrdered size={14} aria-hidden /> Editar passos
          </button>
          <button aria-pressed={showCode} onClick={() => setShowCode(!showCode)}>
            <Code size={14} aria-hidden /> {showCode ? 'Ver Gherkin' : 'Ver código'}
          </button>
          <Menu label="Mais">
            <MenuItem
              icon={<Download size={14} aria-hidden />}
              onClick={() =>
                sentinel
                  .exportTest(test.id)
                  .then((file) => file && notify({ kind: 'ok', text: `Exportado em ${file}` }))
                  .catch(fail)
              }
            >
              Exportar
            </MenuItem>
            <MenuItem
              icon={<Copy size={14} aria-hidden />}
              disabled={editingSteps}
              onClick={() =>
                sentinel
                  .duplicateTest(test.id)
                  .then(({ id }) => open(id))
                  .catch(fail)
              }
            >
              Duplicar
            </MenuItem>
            <MenuItem icon={<Pencil size={14} aria-hidden />} onClick={() => setEditing({ feature: test.feature, name: test.name })}>
              Renomear
            </MenuItem>
            <MenuItem icon={<Tag size={14} aria-hidden />} onClick={() => setTagging(test.tags?.join(', ') ?? '')}>
              Etiquetas
            </MenuItem>
            <MenuItem icon={<Trash2 size={14} aria-hidden />} danger disabled={busy} onClick={() => void remove()}>
              Excluir
            </MenuItem>
          </Menu>
        </div>
      </header>

      {editingSteps ? (
        <StepEditor
          steps={test.steps}
          examples={examples ?? null}
          data={names}
          methods={methods}
          cancel={() => setEditingSteps(false)}
          save={(steps, table) =>
            void sentinel
              .updateSteps(test.id, steps, table)
              .then((next) => {
                replace(next)
                setRepair(null)
                setEditingSteps(false)
                notify({ kind: 'ok', text: 'Passos salvos. Execute o teste para conferir.' })
              })
              .catch(fail)
          }
        />
      ) : showCode ? (
        <pre className="code">{toPlaywright(withoutSecrets(test, names), names, methods)}</pre>
      ) : (
        <ol className="steps">
          <li className="heading">Funcionalidade: {test.feature}</li>
          <li className="heading">
            {scenarioKeyword(test)}: {test.name}
          </li>
          {gherkinLines(test.steps).map((line, index) => {
            const done = running ? index < current.step : lastRun !== null && (failedStep === null || index < failedStep)
            const step = test.steps[index]!
            return (
              <li
                key={index}
                style={{ '--i': index } as CSSProperties}
                className={
                  running && index === current.step ? 'current' : !running && index === failedStep ? 'failed' : done ? 'done' : undefined
                }
              >
                <GherkinLine text={line} />
                {step.action === 'usar' && findMethod(methods, step.method) && (
                  <details className="inside" open={!running && index === failedStep}>
                    <summary>{findMethod(methods, step.method)!.steps.length} passos</summary>
                    <ol>
                      {expandStep({ ...step, values: hideSecrets(step) }, methods).map((leaf, part) => (
                        <li
                          key={part}
                          className={!running && index === failedStep && part === lastRun?.failedPart ? 'error-text' : undefined}
                        >
                          {describeStep(leaf)}
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
                {!running && index === failedStep && <p className="error-text">{lastRun?.message}</p>}
                {needsSecret(step) && (
                  <SecretField onSave={(value) => sentinel.setTestSecret(test.id, index, value).then(replace).catch(fail)} />
                )}
              </li>
            )
          })}
          {examples && (
            <li className="heading">
              Exemplos{running && `: ${current.example + 1} de ${examples.rows.length}`}
              <table className="examples">
                <thead>
                  <tr>
                    <th />
                    {examples.columns.map((name) => (
                      <th key={name}>{name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {examples.rows.map((row, line) => {
                    const failedRow = !running && lastRun?.failedExamples?.includes(line)
                    return (
                      <tr key={line}>
                        <td>
                          {!running && lastRun ? (
                            <>
                              <StatusIcon tone={failedRow ? 'erro' : 'ok'} /> {failedRow ? 'Falhou' : 'Passou'}
                            </>
                          ) : (
                            line + 1
                          )}
                        </td>
                        {row.map((cell, column) => (
                          <td key={column}>{hidden.includes(examples.columns[column]!) ? '(senha)' : cell}</td>
                        ))}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </li>
          )}
        </ol>
      )}

      {lastRun && !lastRun.ok && !running && !editingSteps && (
        <ScreenChanges
          key={`telas ${lastRun.startedAt}`}
          id={test.id}
          fail={fail}
          onApproved={(left) =>
            notify({
              kind: 'ok',
              text: left ? 'Tela aprovada. Ainda há outra para conferir.' : 'Tela aprovada. Execute o teste para conferir.',
            })
          }
        />
      )}
      {lastRun && !lastRun.ok && !running && !editingSteps && (
        <section className="failure" aria-label="Falha">
          <FailureView key={lastRun.startedAt} id={test.id} notify={notify} />
          <div className="failure-actions">
            <h3>O que fazer com esta falha</h3>
            <p className="hint">Se é um defeito do sistema, relate como bug. Nada é salvo antes da sua revisão.</p>
            <button disabled={busy || reporting} onClick={() => void report()}>
              <BugIcon size={14} aria-hidden /> {bugs.length > 0 ? 'Relatar outro bug' : 'Relatar bug'}
            </button>
            {bugs.length > 0 && (
              <p className="hint">
                Já relatados:
                {bugs.map(({ id, title }) => (
                  <button key={id} className="link" title={title} onClick={() => openBug(id)}>
                    Bug {id}
                  </button>
                ))}
              </p>
            )}
            {failed && 'target' in failed && !repair && (
              <>
                <p className="hint">Se a tela mudou de propósito, a IA procura o elemento novo e você aprova a troca.</p>
                <button
                  disabled={busy}
                  onClick={() => {
                    setRepairing(true)
                    sentinel
                      .proposeRepair(test.id)
                      .then(setRepair)
                      .catch(fail)
                      .finally(() => setRepairing(false))
                  }}
                >
                  <Sparkles size={14} className={repairing ? 'pulse' : undefined} aria-hidden />{' '}
                  {repairing ? 'Procurando o elemento' : `Propor correção com ${CONNECTOR_NAME[settings.connector]}`}
                </button>
                {repairing && (
                  <button className="link" onClick={() => void sentinel.stopTest(test.id)}>
                    Interromper
                  </button>
                )}
              </>
            )}
          </div>
        </section>
      )}
      {repair && failed && 'target' in failed && !editingSteps && (
        <div className="proposal">
          <h3>
            <Wrench size={14} aria-hidden /> Correção proposta
          </h3>
          <p>
            Trocar "{failed.target.label}" por "{repair.target.label}".
          </p>
          {repair.method && (
            <p className="hint">O elemento faz parte do método "{repair.method}". A correção vale para todos os testes que o usam.</p>
          )}
          <pre>{`Antes:  ${failed.target.selectors[0]}\nDepois: ${repair.target.selectors[0]}`}</pre>
          <div className="row wrap">
            <button
              className="primary"
              onClick={() =>
                sentinel
                  .applyRepair(test.id, repair)
                  .then(async (next) => {
                    replace(next)
                    setRepair(null)
                    if (repair.method) await reload()
                    notify({ kind: 'ok', text: 'Correção aplicada. Execute o teste para conferir.' })
                  })
                  .catch(fail)
              }
            >
              Aprovar correção
            </button>
            <button onClick={() => setRepair(null)}>Descartar</button>
          </div>
        </div>
      )}
      {!editingSteps && (test.covers?.length ?? 0) > 0 && (
        <details className="covers">
          <summary>
            <ChevronRight size={14} aria-hidden /> <span>Regras conferidas</span> <small>{test.covers!.length}</small>
          </summary>
          <ul>
            {test.covers!.map(({ doc, rule }) => (
              <li key={`${doc} ${rule}`}>
                {rule} <small>{doc}</small>
              </li>
            ))}
          </ul>
        </details>
      )}
      {!editingSteps && <TestHistory runs={history} />}
    </section>
  )
}

/** Tela da falha e, quando houve gravação, o vídeo da execução. */
function FailureView({ id, notify }: { id: number } & Pick<Props, 'notify'>) {
  const [image, setImage] = useState<string | null>(null)
  const [video, setVideo] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    let url: string | null = null
    let gone = false
    void sentinel.failureImage(id).then(setImage, () => {})
    void sentinel.failureVideo(id).then(
      (bytes) => {
        if (!bytes || gone) return
        url = URL.createObjectURL(new Blob([bytes], { type: 'video/webm' }))
        setVideo(url)
      },
      () => {},
    )
    return () => {
      gone = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [id])
  if (!image && !video) return null
  const watching = video !== null && (playing || !image)
  return (
    <figure>
      {watching ? (
        <video src={video} controls autoPlay muted aria-label="Vídeo da falha" />
      ) : (
        <Zoom src={image!} alt="Tela no momento da falha" />
      )}
      <figcaption className="row wrap hint">
        {watching ? 'Execução até a falha' : 'Tela no momento da falha'}
        {video && image && (
          <button onClick={() => setPlaying(!playing)}>
            {watching ? <ImageIcon size={14} aria-hidden /> : <Film size={14} aria-hidden />} {watching ? 'Ver tela' : 'Ver vídeo'}
          </button>
        )}
        {video && (
          <button
            onClick={() =>
              sentinel
                .saveVideo(id)
                .then((file) => file && notify({ kind: 'ok', text: `Vídeo salvo em ${file}` }))
                .catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
            }
          >
            <Download size={14} aria-hidden /> Salvar vídeo
          </button>
        )}
      </figcaption>
    </figure>
  )
}

function SecretField({ onSave }: { onSave: (value: string) => void }) {
  const [value, setValue] = useState('')
  return (
    <form
      className="row secret"
      onSubmit={(event) => {
        event.preventDefault()
        onSave(value)
      }}
    >
      <input
        type="password"
        aria-label="Senha de teste"
        placeholder="Senha de teste"
        value={value}
        onChange={({ target }) => setValue(target.value)}
      />
      <button disabled={!value}>Salvar senha</button>
    </form>
  )
}

const needsSecret = (step: Step): boolean =>
  step.action === 'usar'
    ? (step.secret ?? []).some((name) => !step.values[name])
    : step.action === 'preencher' && !!step.secret && !step.value

const hideSecrets = ({ values, secret = [] }: UseStep): Record<string, string> =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [name, secret.includes(name) ? '' : value]))
