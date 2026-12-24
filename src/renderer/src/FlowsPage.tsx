import { Blocks, Code, Copy, ListOrdered, Pencil, Trash2, Ungroup } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { dataNames } from '../../shared/data'
import { METHOD_NAME_LIMIT, type Method } from '../../shared/methods'
import { withoutDocuments } from '../../shared/documents'
import { gherkinLines, isAppStep, methodsToPlaywright, type LeafStep, type TestCase } from '../../shared/steps'
import type { ProjectView, Settings } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { codeState, ProjectCode } from './ProjectCode'
import { StepEditor } from './StepEditor'
import { canLeave, useUnsaved } from './unsaved'
import { confirmAction } from './ui/Dialog'
import { GherkinLine } from './ui/Gherkin'

interface Props {
  methods: Method[]
  tests: TestCase[]
  settings: Settings
  project: ProjectView | null
  /** Há testes em execução: os fluxos esperam. */
  busy: boolean
  /** Botões que alternam entre as partes do projeto. */
  views: ReactNode
  notify: (notice: Notice | null) => void
  reload: () => Promise<void>
  openTest: (id: number) => void
}

export function FlowsPage({ methods, tests, settings, project, busy, views, notify, reload, openTest }: Props) {
  const [selected, setSelected] = useState<string | null>(null)
  const method = methods.find(({ name }) => name === selected) ?? methods[0]!
  const usersOf = (name: string) => tests.filter(({ steps }) => steps.some((step) => step.action === 'usar' && step.method === name))
  return (
    <div className="register">
      <header className="register-head">
        <div className="row">
          <h2>Testes</h2>
          {views}
        </div>
      </header>
      <div className="bugs">
        <div className="list-pane">
          <ul className="bug-list scroll">
            {methods.map(({ name, steps }) => (
              <li key={name}>
                <button
                  aria-current={name === method.name ? 'true' : undefined}
                  onClick={() => void canLeave().then((yes) => yes && setSelected(name))}
                >
                  <Blocks size={15} aria-hidden />
                  <div>
                    <span>{name}</span>
                    <small>
                      {steps.length === 1 ? '1 passo' : `${steps.length} passos`}, {usage(usersOf(name).length)}
                    </small>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <p className="hint pad">Passos que vários testes repetem. O agente cria e reutiliza sozinho.</p>
        </div>
        <MethodDetail
          key={method.name}
          method={method}
          users={usersOf(method.name)}
          settings={settings}
          project={project}
          busy={busy}
          notify={notify}
          openTest={openTest}
          changed={async (name) => {
            setSelected(name)
            await reload()
          }}
        />
      </div>
    </div>
  )
}

const usage = (count: number) => (count === 0 ? 'sem uso' : count === 1 ? 'usado em 1 teste' : `usado em ${count} testes`)

interface DetailProps extends Pick<Props, 'settings' | 'project' | 'busy' | 'notify' | 'openTest'> {
  method: Method
  users: TestCase[]
  changed: (name: string | null) => Promise<void>
}

function MethodDetail({ method, users, settings, project, busy, notify, openTest, changed }: DetailProps) {
  const [name, setName] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  useUnsaved('o novo nome', name !== null && name !== method.name)
  const state = codeState(project, (item) => item.kind === 'fluxo' && item.name === method.name)
  const locked = busy || state !== null
  const [showCode, setShowCode] = useState(false)
  const names = dataNames(settings.environments, settings.data)
  // Na tela, CPF e CNPJ seguem a opção de mascaramento. O método guarda e usa o valor real.
  const { methods, names: documents } = settings.mask ? withoutDocuments({ steps: [] }, [method]) : { methods: [method], names: [] }
  const shown = methods[0]!
  const onApp = method.steps.some(isAppStep)
  const code = methodsToPlaywright([shown], [...names, ...documents])
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const save = (next: { name: string; steps: LeafStep[] }, text: string) =>
    void sentinel
      .saveMethod(method.name, next)
      .then(() => changed(next.name.replace(/\s+/g, ' ').trim()))
      .then(() => {
        setName(null)
        setEditing(false)
        notify({ kind: 'ok', text })
      })
      .catch(fail)
  const undo = async () => {
    const yes = await confirmAction({
      title: users.length ? 'Separar este fluxo em passos?' : 'Excluir este fluxo?',
      text: users.length
        ? `Os passos voltam para cada teste que usa "${method.name}" (${users.length}), e o fluxo deixa de existir. Nenhum teste deixa de funcionar.`
        : `Nenhum teste usa "${method.name}". Os passos dele serão apagados.`,
      action: users.length ? 'Separar em passos' : 'Excluir fluxo',
    })
    if (yes)
      await sentinel
        .dissolveMethod(method.name)
        .then(() => changed(null))
        .catch(fail)
  }

  return (
    <section className="bug-detail scroll">
      <header className="detail-head">
        {name === null ? (
          <div>
            <h2>{method.name}</h2>
            <p className="hint">
              {method.params.length ? `Muda a cada uso: ${method.params.join(', ')}. ` : 'Faz sempre o mesmo. '}
              {usage(users.length)[0]!.toUpperCase() + usage(users.length).slice(1)}.
            </p>
          </div>
        ) : (
          <form
            className="bug-form"
            onSubmit={(event) => {
              event.preventDefault()
              save({ name, steps: method.steps }, 'Fluxo renomeado em todos os testes.')
            }}
          >
            <label>
              Nome do fluxo
              <input autoFocus maxLength={METHOD_NAME_LIMIT} value={name} onChange={({ target }) => setName(target.value)} />
            </label>
            <div className="row wrap">
              <button className="primary">Salvar nome</button>
              <button type="button" onClick={() => setName(null)}>
                Cancelar
              </button>
            </div>
          </form>
        )}
        <div className="row wrap">
          <button disabled={locked || editing || name !== null} onClick={() => setEditing(true)}>
            <ListOrdered size={14} aria-hidden /> Editar passos
          </button>
          <button disabled={locked || editing} onClick={() => setName(method.name)}>
            <Pencil size={14} aria-hidden /> Renomear
          </button>
          {!onApp && (
            <button aria-pressed={showCode} onClick={() => setShowCode(!showCode)}>
              <Code size={14} aria-hidden /> {showCode ? 'Ver passos' : 'Ver código'}
            </button>
          )}
          {showCode && (
            <button
              onClick={() => void navigator.clipboard.writeText(code).then(() => notify({ kind: 'ok', text: 'Código copiado.' }), fail)}
            >
              <Copy size={14} aria-hidden /> Copiar
            </button>
          )}
          <button disabled={locked || editing} onClick={() => void undo()}>
            {users.length ? <Ungroup size={14} aria-hidden /> : <Trash2 size={14} aria-hidden />} {users.length ? 'Separar em passos' : 'Excluir'}
          </button>
        </div>
      </header>
      {state && <ProjectCode state={state} notify={notify} />}
      {project && (project.login === method.name || project.logins.includes(method.name)) && (
        <div>
          <label className="check">
            <input
              type="checkbox"
              checked={project.login === method.name}
              disabled={busy}
              onChange={({ target }) => void sentinel.setProjectLogin(target.checked ? method.name : null).catch(fail)}
            />
            Entrar no sistema uma vez, com este fluxo
          </label>
          <p className="hint under-check">
            No projeto Playwright, o login é feito antes dos testes e vale para todos. Desmarque se cada teste deve entrar por conta própria.
          </p>
        </div>
      )}
      {editing ? (
        <StepEditor
          steps={method.steps}
          examples={null}
          data={names}
          params={method.params}
          app={onApp}
          cancel={() => setEditing(false)}
          save={(steps) =>
            save({ name: method.name, steps: steps as LeafStep[] }, 'Fluxo salvo. Execute os testes que o usam para conferir.')
          }
        />
      ) : showCode ? (
        <pre className="code">{code}</pre>
      ) : (
        <ol className="steps">
          {gherkinLines(shown.steps, settings.testStyle.keywords).map((line, index) => (
            <li key={index} style={{ '--i': index } as CSSProperties}>
              <GherkinLine text={line} />
            </li>
          ))}
        </ol>
      )}
      {users.length > 0 && !editing && (
        <section>
          <h3>Testes que usam</h3>
          <ul className="plain">
            {users.map(({ id, name: title }) => (
              <li key={id}>
                <button className="link" onClick={() => void canLeave().then((yes) => yes && openTest(id))}>
                  {title}
                </button>{' '}
                <small className="hint">nº {id}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  )
}
