import { useEffect, useState } from 'react'
import { BROWSER_LABEL } from '../../shared/browsers'
import { dataNames, secretColumns, withoutSecrets } from '../../shared/data'
import { gherkinLines, scenarioKeyword, toPlaywright, type TestCase } from '../../shared/steps'
import { CONNECTOR_NAME } from '../../shared/connectors'
import type { Bug, Draft, Repair, Settings, TestProgress } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { describeBatch } from '../../shared/schedule'
import { BrowserSelect } from './BrowserSelect'
import { isUnstable, type PastRun } from '../../shared/history'
import { ReportPanel } from './ReportPanel'
import { ScheduleForm } from './ScheduleForm'
import { StepEditor } from './StepEditor'
import { TestHistory } from './TestHistory'

interface Props {
  selected: number | null
  select: (id: number) => void
  progress: TestProgress[]
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  notify: (notice: Notice | null) => void
  goToAgent: () => void
  goToBrowser: () => void
  openBug: (id: number) => void
}

function status(test: TestCase): { label: string; className: string } {
  if (!test.lastRun) return { label: 'Não executado', className: '' }
  return test.lastRun.ok ? { label: 'Passou', className: 'ok' } : { label: 'Falhou', className: 'critica' }
}

export function TestsPage({ selected, select, progress, settings, save, notify, goToAgent, goToBrowser, openBug }: Props) {
  const [tests, setTests] = useState<TestCase[] | null>(null)
  const [history, setHistory] = useState<Record<number, PastRun[]>>({})
  const [bugs, setBugs] = useState<Bug[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [feature, setFeature] = useState('')
  const [search, setSearch] = useState('')
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const load = () =>
    Promise.all([sentinel.listTests(), sentinel.testHistory(), sentinel.listBugs()])
      .then(([list, runs, saved]) => {
        setBugs(saved)
        setTests(list)
        setHistory(runs)
      })
      .catch(fail)

  // Um teste também roda por agendamento ou pela IDE: ao fim de cada um, a lista traz o resultado.
  useEffect(() => void load(), [progress.length])
  // Um relato que não foi salvo termina ao ser trocado ou ao sair da página.
  useEffect(() => () => void (draft && sentinel.discardDraft(draft.id)), [draft])

  if (!tests) return null
  if (tests.length === 0) {
    return (
      <div className="empty">
        <h2>Nenhum teste salvo</h2>
        <p>Peça um teste ao agente ou grave você mesmo no navegador. Depois, reexecute quando quiser, sem usar IA.</p>
        <button className="primary" onClick={goToAgent}>
          Pedir um teste
        </button>
        <button onClick={goToBrowser}>Gravar no navegador</button>
      </div>
    )
  }
  const features = [...new Set(tests.map((item) => item.feature))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  // A funcionalidade escolhida pode ter sido renomeada ou excluída.
  const chosen = features.includes(feature) ? feature : ''
  const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const listed = tests.filter((item) => (!chosen || item.feature === chosen) && plain(`${item.name} ${item.feature} ${item.id}`).includes(plain(search.trim())))
  const broken = listed.filter(({ lastRun }) => lastRun && !lastRun.ok)
  const test = listed.find(({ id }) => id === selected) ?? listed[0]
  const run = (items: TestCase[]) =>
    sentinel
      .runTests(items.map(({ id }) => id))
      .then((result) => notify({ kind: result.failed.length ? 'erro' : 'ok', text: describeBatch(result) }))
      .catch(fail)

  return (
    <div className={draft ? 'bugs reporting' : 'bugs'}>
      <div className="list-pane">
        <div className="row list-tools">
          <span className="hint">
            {listed.length} {listed.length === 1 ? 'teste' : 'testes'}
          </span>
          <button
            onClick={() =>
              sentinel
                .exportReport(listed.map(({ id }) => id))
                .then((file) => file && notify({ kind: 'ok', text: `Relatório salvo em ${file}` }))
                .catch(fail)
            }
          >
            Relatório
          </button>
          <button disabled={progress.length > 0 || listed.length === 0} onClick={() => run(listed)}>
            Executar todos
          </button>
        </div>
        <div className="run-options">
          <input type="search" aria-label="Buscar testes" placeholder="Buscar testes" value={search} onChange={({ target }) => setSearch(target.value)} />
          {broken.length > 0 && (
            <button disabled={progress.length > 0} onClick={() => run(broken)}>
              Repetir {broken.length === 1 ? 'a falha' : `as ${broken.length} falhas`}
            </button>
          )}
          {features.length > 1 && (
            <label>
              Funcionalidade
              <select value={chosen} onChange={({ target }) => setFeature(target.value)}>
                <option value="">Todas</option>
                {features.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
          )}
          {settings.environments.length > 0 && (
            <label>
              Ambiente
              <select value={settings.environment} onChange={({ target }) => void save({ environment: target.value })}>
                <option value="">Endereços gravados no teste</option>
                {settings.environments.map(({ name }) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
          )}
          <BrowserSelect
            label="Navegador"
            value={settings.testBrowser}
            onChange={(testBrowser) => void save({ testBrowser })}
            notify={notify}
          />
          {settings.testBrowser !== 'embutido' && (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={settings.testWindow}
                  onChange={({ target }) => void save({ testWindow: target.checked })}
                />
                Mostrar a janela
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={settings.testLogin}
                  onChange={({ target }) => void save({ testLogin: target.checked })}
                />
                Usar o login do navegador embutido
              </label>
            </>
          )}
          <ScheduleForm
            schedule={settings.schedule}
            features={features}
            embedded={settings.testBrowser === 'embutido'}
            save={(schedule) => void save({ schedule })}
          />
        </div>
        <ul className="bug-list scroll">
          {listed.map((item) => {
            const { label, className } = status(item)
            return (
              <li key={item.id}>
                <button aria-current={item.id === test?.id ? 'true' : undefined} onClick={() => select(item.id)}>
                  <span>{item.name}</span>
                  <small>
                    <i className={`dot ${className}`} /> {progress.some(({ testId }) => testId === item.id) ? 'Executando' : label}
                    {isUnstable(history[item.id] ?? []) && ', instável'}, {item.feature}
                  </small>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      {!test ? (
        <p className="empty">Nenhum teste corresponde à busca.</p>
      ) : (
      <TestDetail
        key={test.id}
        test={test}
        history={history[test.id] ?? []}
        progress={progress}
        settings={settings}
        notify={notify}
        reload={load}
        bugs={bugs.filter(({ evidence }) => evidence.test?.id === test.id)}
        reporting={draft !== null}
        report={() => sentinel.reportTest(test.id).then(setDraft).catch(fail)}
        openBug={openBug}
        replace={(next) => setTests(tests.map((item) => (item.id === next.id ? next : item)))}
        open={async (id) => {
          setSearch('')
          await load()
          select(id)
        }}
      />
      )}
      {draft && (
        <ReportPanel
          key={draft.id}
          draft={draft}
          settings={settings}
          save={save}
          onSaved={(bug) => {
            setDraft(null)
            notify({ kind: 'ok', text: `Bug ${bug.id} salvo.` })
            void load()
          }}
          onDiscard={() => setDraft(null)}
        />
      )}
    </div>
  )
}

interface DetailProps extends Pick<Props, 'progress' | 'settings' | 'notify'> {
  test: TestCase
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

function TestDetail({ test, history, bugs, reporting, report, openBug, progress, settings, notify, reload, replace, open }: DetailProps) {
  const [showCode, setShowCode] = useState(false)
  const [editing, setEditing] = useState<{ feature: string; name: string } | null>(null)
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
  const failed = failedStep === null ? undefined : test.steps[failedStep]
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })

  return (
    <section className="bug-detail scroll">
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
          <h2>{test.name}</h2>
          <p className="hint">
            {test.feature}
            {test.viewport && `, ${test.viewport.width} x ${test.viewport.height}`}
            {lastRun &&
              `, última execução em ${new Date(lastRun.startedAt).toLocaleString('pt-BR')} no ${BROWSER_LABEL[lastRun.browser]}${lastRun.environment ? `, em ${lastRun.environment}` : ''} (${(lastRun.durationMs / 1000).toFixed(1)} s)`}
          </p>
        </div>
      )}
      <div className="row wrap">
        {running ? (
          <button onClick={() => void sentinel.stopTest(test.id)}>Interromper</button>
        ) : (
          <button
            className="primary"
            disabled={busy || editingSteps}
            onClick={() => {
              setRepair(null)
              sentinel.runTest(test.id).then(replace).catch(fail)
            }}
          >
            Executar
          </button>
        )}
        <button aria-pressed={showCode} onClick={() => setShowCode(!showCode)}>
          {showCode ? 'Ver Gherkin' : 'Ver código'}
        </button>
        <button
          onClick={() =>
            sentinel
              .exportTest(test.id)
              .then((file) => file && notify({ kind: 'ok', text: `Exportado em ${file}` }))
              .catch(fail)
          }
        >
          Exportar
        </button>
        <button disabled={busy || editingSteps} onClick={() => setEditingSteps(true)}>
          Editar passos
        </button>
        <button disabled={editingSteps} onClick={() => sentinel.duplicateTest(test.id).then(({ id }) => open(id)).catch(fail)}>
          Duplicar
        </button>
        <button onClick={() => setEditing({ feature: test.feature, name: test.name })}>Renomear</button>
        <button
          className="danger"
          disabled={busy}
          onClick={() => {
            if (confirm(`Excluir o teste "${test.name}"?`)) sentinel.deleteTest(test.id).then(reload).catch(fail)
          }}
        >
          Excluir
        </button>
      </div>

      {editingSteps ? (
        <StepEditor
          steps={test.steps}
          examples={examples ?? null}
          data={names}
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
        <pre className="code">{toPlaywright(withoutSecrets(test, names), names)}</pre>
      ) : (
        <ol className="steps">
          <li className="heading"># language: pt</li>
          <li className="heading">Funcionalidade: {test.feature}</li>
          <li className="heading">{scenarioKeyword(test)}: {test.name}</li>
          {gherkinLines(test.steps).map((line, index) => {
            const done = running
              ? index < current.step
              : lastRun !== null && (failedStep === null || index < failedStep)
            const step = test.steps[index]!
            return (
              <li
                key={index}
                className={
                  running && index === current.step ? 'current' : !running && index === failedStep ? 'failed' : done ? 'done' : undefined
                }
              >
                {line}
                {!running && index === failedStep && <p className="error-text">{lastRun?.message}</p>}
                {step.action === 'preencher' && step.secret && !step.value && (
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
                        <td>{!running && lastRun ? <><i className={`dot ${failedRow ? 'critica' : 'ok'}`} /> {failedRow ? 'Falhou' : 'Passou'}</> : line + 1}</td>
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

      {lastRun && !lastRun.ok && !running && !editingSteps && <FailureImage key={lastRun.startedAt} id={test.id} />}
      {lastRun && !lastRun.ok && !running && !editingSteps && (
        <div className="failure-bug">
          <p className="hint">
            {bugs.length > 0 ? 'Bugs já relatados a partir deste teste:' : 'Se a falha é um defeito do sistema, relate como bug. Nada é salvo antes da sua revisão.'}
            {bugs.map(({ id, title }) => (
              <button key={id} className="link" title={title} onClick={() => openBug(id)}>
                Bug {id}
              </button>
            ))}
          </p>
          <button disabled={busy || reporting} onClick={() => void report()}>
            {bugs.length > 0 ? 'Relatar outro bug' : 'Relatar bug'}
          </button>
        </div>
      )}
      {failed && 'target' in failed && !running && !repair && !editingSteps && (
        <div className="row wrap">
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
            {repairing
              ? 'Procurando o elemento'
              : `Propor correção com ${CONNECTOR_NAME[settings.connector]}`}
          </button>
          {repairing && (
            <button className="link" onClick={() => void sentinel.stopTest(test.id)}>
              Interromper
            </button>
          )}
        </div>
      )}
      {repair && failed && 'target' in failed && !editingSteps && (
        <div className="proposal">
          <h2>Correção proposta</h2>
          <p>
            Trocar "{failed.target.label}" por "{repair.target.label}".
          </p>
          <pre>{`Antes:  ${failed.target.selectors[0]}\nDepois: ${repair.target.selectors[0]}`}</pre>
          <div className="row wrap">
            <button
              className="primary"
              onClick={() =>
                sentinel
                  .applyRepair(test.id, repair)
                  .then((next) => {
                    replace(next)
                    setRepair(null)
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
      {!editingSteps && <TestHistory runs={history} />}
    </section>
  )
}

function FailureImage({ id }: { id: number }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => void sentinel.failureImage(id).then(setUrl, () => {}), [id])
  if (!url) return null
  return (
    <figure className="failure">
      <figcaption className="hint">Tela no momento da falha</figcaption>
      <img src={url} alt="Tela no momento da falha" />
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
      <input type="password" aria-label="Senha de teste" placeholder="Senha de teste" value={value} onChange={({ target }) => setValue(target.value)} />
      <button disabled={!value}>Salvar senha</button>
    </form>
  )
}
