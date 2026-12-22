import { useEffect, useState } from 'react'
import { BROWSER_LABEL } from '../../shared/browsers'
import { gherkinLines, toPlaywright, type TestCase } from '../../shared/steps'
import { CONNECTOR_NAME } from '../../shared/connectors'
import type { Repair, Settings, TestProgress } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { BrowserSelect } from './BrowserSelect'

/** Execuções simultâneas em "Executar todos" com navegador externo. */
const PARALLEL = 3

interface Props {
  selected: number | null
  select: (id: number) => void
  progress: TestProgress[]
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  notify: (notice: Notice | null) => void
  goToAgent: () => void
  goToBrowser: () => void
}

function status(test: TestCase): { label: string; className: string } {
  if (!test.lastRun) return { label: 'Não executado', className: '' }
  return test.lastRun.ok ? { label: 'Passou', className: 'ok' } : { label: 'Falhou', className: 'critica' }
}

export function TestsPage({ selected, select, progress, settings, save, notify, goToAgent, goToBrowser }: Props) {
  const [tests, setTests] = useState<TestCase[] | null>(null)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const load = () => sentinel.listTests().then(setTests).catch(fail)

  useEffect(() => void load(), [])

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
  const test = tests.find(({ id }) => id === selected) ?? tests[0]!
  const runAll = async () => {
    const queue = tests.map(({ id }) => id)
    const work = async () => {
      for (let id = queue.pop(); id !== undefined; id = queue.pop()) await sentinel.runTest(id)
    }
    const workers = settings.testBrowser === 'embutido' ? 1 : PARALLEL
    try {
      await Promise.all(Array.from({ length: workers }, work))
    } catch (error) {
      // Navegador ausente ou execução interrompida: o resto da fila também para.
      queue.length = 0
      fail(error)
    }
    await load()
  }

  return (
    <div className="bugs">
      <div className="list-pane">
        <div className="row list-tools">
          <span className="hint">
            {tests.length} {tests.length === 1 ? 'teste' : 'testes'}
          </span>
          <button disabled={progress.length > 0} onClick={runAll}>
            Executar todos
          </button>
        </div>
        <div className="run-options">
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
        </div>
        <ul className="bug-list scroll">
          {tests.map((item) => {
            const { label, className } = status(item)
            return (
              <li key={item.id}>
                <button aria-current={item.id === test.id ? 'true' : undefined} onClick={() => select(item.id)}>
                  <span>{item.name}</span>
                  <small>
                    <i className={`dot ${className}`} /> {progress.some(({ testId }) => testId === item.id) ? 'Executando' : label}, {item.feature}
                  </small>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <TestDetail
        key={test.id}
        test={test}
        progress={progress}
        settings={settings}
        notify={notify}
        reload={load}
        replace={(next) => setTests(tests.map((item) => (item.id === next.id ? next : item)))}
      />
    </div>
  )
}

interface DetailProps extends Pick<Props, 'progress' | 'settings' | 'notify'> {
  test: TestCase
  reload: () => Promise<void>
  replace: (test: TestCase) => void
}

function TestDetail({ test, progress, settings, notify, reload, replace }: DetailProps) {
  const [showCode, setShowCode] = useState(false)
  const [editing, setEditing] = useState<{ feature: string; name: string } | null>(null)
  const [repair, setRepair] = useState<Repair | null>(null)
  const [repairing, setRepairing] = useState(false)
  const current = progress.find(({ testId }) => testId === test.id)
  const running = current !== undefined && !repairing
  const busy = current !== undefined || repairing
  const { lastRun } = test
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
              `, última execução em ${new Date(lastRun.startedAt).toLocaleString('pt-BR')} no ${BROWSER_LABEL[lastRun.browser]} (${(lastRun.durationMs / 1000).toFixed(1)} s)`}
          </p>
        </div>
      )}
      <div className="row wrap">
        {running ? (
          <button onClick={() => void sentinel.stopTest(test.id)}>Interromper</button>
        ) : (
          <button
            className="primary"
            disabled={busy}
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

      {showCode ? (
        <pre className="code">{toPlaywright(test)}</pre>
      ) : (
        <ol className="steps">
          <li className="heading"># language: pt</li>
          <li className="heading">Funcionalidade: {test.feature}</li>
          <li className="heading">Cenário: {test.name}</li>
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
        </ol>
      )}

      {failed && 'target' in failed && !running && !repair && (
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
      {repair && failed && 'target' in failed && (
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
    </section>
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
