import { PageTimes } from './PageTimes'
import {
  Bug as BugIcon,
  ChevronRight,
  Code,
  Copy,
  Download,
  Eye,
  Film,
  FolderInput,
  Image as ImageIcon,
  ListOrdered,
  Pencil,
  Play,
  Sparkles,
  StepForward,
  Square,
  Tag,
  Trash2,
  TriangleAlert,
  Wrench,
  X,
} from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { placeOf } from '../../shared/browsers'
import { dataNames, secretColumns } from '../../shared/data'
import { withoutDocuments } from '../../shared/documents'
import { SESSION_LABEL, startsClean, type TestSession } from '../../shared/session'
import { describeLocator } from '../../shared/locators'
import { expandStep, findMethod, isAppTest, type Method } from '../../shared/methods'
import { NETWORK_PHRASE } from '../../shared/condition'
import { attemptsText, seconds, type PastRun } from '../../shared/history'
import { findsProblems, describeStep, GHERKIN, gherkinLines, midSentence, scenarioKeyword, type Step, type TestCase, type TestRun, type UseStep } from '../../shared/steps'
import type { AiChoice, Bug, Repair } from '../../shared/types'
import { keysOf } from '../../shared/shortcuts'
import { messageOf, sentinel } from './bridge'
import { canLeave, useUnsaved } from './unsaved'
import { useKeydown, useShortcuts, useTip } from './shortcuts'
import { codeState, ProjectCode } from './ProjectCode'
import { Problems } from './Problems'
import { ScreenChanges } from './ScreenChanges'
import { taskAi } from '../../shared/task-models'
import { AiSelect } from './AiSelect'
import { FailureCause } from './FailureCause'
import { FolderForm } from './FolderForm'
import { codeOf } from './code'
import { TestHistory } from './TestHistory'
import { LineageTab } from './LineageTab'
import { testStatus, type Props as PageProps } from './TestsPage'
import { ExportDialog } from './ExportDialog'
import { Badge, StatusIcon } from './ui/Badge'
import { confirmAction } from './ui/Dialog'
import { GherkinLine } from './ui/Gherkin'
import { Menu, MenuItem } from './ui/Menu'
import { Tabs } from './ui/Tabs'
import { Zoom } from './ui/Zoom'

interface Props extends Pick<PageProps, 'project' | 'versions' | 'openVersions' | 'progress' | 'settings' | 'save' | 'notify'> {
  test: TestCase
  methods: Method[]
  history: PastRun[]
  /** Bugs já relatados a partir deste teste. */
  bugs: Bug[]
  /** Há um relato aberto, deste ou de outro teste. */
  reporting: boolean
  /** Relata um problema do resultado, pela posição dele. */
  reportProblem: (index: number) => void
  /** Com `first`, relata a primeira falha de um teste que repetiu. */
  report: (first?: boolean) => Promise<void>
  /** Abre o teste no construtor. */
  edit: () => void
  /** Abre a edição já parada antes do primeiro passo. */
  debug: () => void
  openBug: (id: number) => void
  folders: string[]
  /** Muda quando a tela da falha foi coberta em um relato. */
  screenRevision: number
  /** Mostra o navegador embutido durante a execução. */
  watch: () => void
  /** A tecla de executar vale para este teste, e não para os marcados na lista. */
  keys: boolean
  close: () => void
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
  reportProblem,
  edit,
  debug,
  openBug,
  folders,
  screenRevision,
  watch,
  keys,
  close,
  project,
  versions,
  openVersions,
  progress,
  settings,
  save,
  notify,
  reload,
  replace,
  open,
}: Props) {
  const [showCode, setShowCode] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [editing, setEditing] = useState<{ feature: string; name: string } | null>(null)
  useUnsaved('o novo nome', editing !== null && (editing.name !== test.name || editing.feature !== test.feature))
  const [tagging, setTagging] = useState<string | null>(null)
  useUnsaved('as etiquetas', tagging !== null && tagging !== (test.tags?.join(', ') ?? ''))
  const [moving, setMoving] = useState(false)
  const [repair, setRepair] = useState<Repair | null>(null)
  const [repairing, setRepairing] = useState(false)
  /** IA trocada só para a próxima correção. */
  const [ai, setAi] = useState<AiChoice | null>(null)
  const current = progress.find(({ testId }) => testId === test.id)
  const running = current !== undefined && !repairing
  const busy = current !== undefined || repairing
  const { lastRun, examples } = test
  /** O código do teste não segue os passos: foi alterado, ou é mantido por uma pessoa. */
  const code = codeState(project, (item) => item.kind === 'teste' && item.test === test.id)
  const names = dataNames(settings.environments, settings.data)
  const hidden = secretColumns(test)
  // Na tela, CPF e CNPJ seguem a opção de mascaramento. O teste guarda e usa o valor real.
  const view = settings.mask ? withoutDocuments(test, methods) : { test, methods, names: [] }
  const shown = view.test
  const { keywords } = settings.testStyle
  const lang = keywords === 'en' ? 'en' : undefined
  const session = test.session ?? ''
  const opened = test.steps.flatMap((step) =>
    step.action === 'usar' && !findMethod(methods, step.method) ? [] : expandStep(step, methods),
  )
  const embedded = settings.testBrowser === 'embutido'
  const onApp = isAppTest(test, methods)
  const failedStep = lastRun && !lastRun.ok ? lastRun.failedStep : null
  const outer = failedStep === null ? undefined : test.steps[failedStep]
  /** O passo que falhou, mesmo quando ele está dentro de um método. */
  const failed = outer?.action === 'usar' ? findMethod(methods, outer.method)?.steps[lastRun?.failedPart ?? -1] : outer
  const state = testStatus(test, running ? current : undefined)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const run = async () => {
    setRepair(null)
    if (embedded && settings.testWatch && !onApp) watch()
    replace(await sentinel.runTest(test.id))
  }
  const { executar } = useShortcuts()
  const tip = useTip()
  useKeydown((event) => {
    const pressed = keysOf(event)
    if (!keys || !pressed || pressed !== executar || event.defaultPrevented || document.querySelector('dialog[open], :popover-open')) return
    event.preventDefault()
    if (!busy && !event.repeat) void run().catch(fail)
  })
  const remove = async () => {
    const yes = await confirmAction({
      title: 'Excluir este teste?',
      text: `"${test.name}" e a captura e o vídeo da falha dele serão apagados deste computador.`,
      action: 'Excluir teste',
    })
    if (!yes) return
    const rows = [...document.querySelectorAll<HTMLElement>('[data-row]')]
    const at = rows.findIndex(({ dataset }) => dataset.row === String(test.id))
    const near = (rows[at + 1] ?? rows[at - 1])?.dataset.row
    try {
      await sentinel.deleteTest(test.id)
      await reload()
      notify({ kind: 'ok', text: 'Teste excluído.' })
      // Quem usa o teclado continua de onde estava.
      requestAnimationFrame(() => document.querySelector<HTMLElement>(near ? `[data-row="${near}"]` : 'main input[type="search"]')?.focus())
    } catch (error) {
      fail(error)
    }
  }

  const body = (
    <>
      {code && <ProjectCode state={code} notify={notify} />}
      {lastRun?.attempts && !running && (
        <Attempts key={`${lastRun.startedAt} ${screenRevision}`} id={test.id} run={lastRun} disabled={busy || reporting} report={report} notify={notify} />
      )}
      {showCode && !code?.manual ? (
        <pre className="code">{codeOf(test, methods, names, settings.mask)}</pre>
      ) : (
        <ol className="steps">
          <li className="heading">
            <span lang={lang}>{GHERKIN[keywords].feature}</span>: {shown.feature}
          </li>
          <li className="heading">
            <span lang={lang}>{scenarioKeyword(test, keywords)}</span>: {shown.name}
          </li>
          {gherkinLines(shown.steps, keywords).map((line, index) => {
            const done = running ? index < current.step : lastRun !== null && (failedStep === null || index < failedStep)
            const step = shown.steps[index]!
            return (
              <li
                key={index}
                style={{ '--i': index } as CSSProperties}
                className={
                  running && index === current.step ? 'current' : !running && index === failedStep ? 'failed' : done ? 'done' : undefined
                }
              >
                <GherkinLine text={line} />
                {step.action === 'usar' && findMethod(view.methods, step.method) && (
                  <details className="inside" open={!running && index === failedStep}>
                    <summary>{findMethod(view.methods, step.method)!.steps.length} passos</summary>
                    <ol>
                      {expandStep({ ...step, values: hideSecrets(step) }, view.methods).map((leaf, part) => (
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
                {needsSecret(test.steps[index]!) && (
                  <SecretField onSave={(value) => sentinel.setTestSecret(test.id, index, value).then(replace).catch(fail)} />
                )}
              </li>
            )
          })}
          {examples && (
            <li className="heading">
              <span lang={lang}>{GHERKIN[keywords].examples}</span>
              {running && `: ${current.example + 1} de ${examples.rows.length}`}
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
                  {(shown.examples ?? examples).rows.map((row, line) => {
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

      {!running && (
        <Problems
          test={test}
          methods={methods}
          bugs={bugs}
          busy={busy || reporting}
          person={versions?.author?.name ?? ''}
          report={reportProblem}
          openBug={openBug}
          replace={replace}
          reload={reload}
          notify={notify}
        />
      )}
      {view.names.length > 0 && (
        <p className="hint">
          Documentos aparecem como {view.names.map((name) => `<${name}>`).join(', ')} porque o mascaramento está ligado. O teste executa com
          o valor real. No código, o valor vem de uma variável de ambiente com esse nome.
        </p>
      )}
      {lastRun && !lastRun.ok && !running && (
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
      {lastRun && !lastRun.ok && !running && (
        <section className="failure" aria-label="Falha">
          <FailureView key={`${lastRun.startedAt} ${screenRevision}`} id={test.id} notify={notify} />
          {findsProblems(failed) && lastRun.problems?.some(({ step, part, state }) => state === 'falha' && step === lastRun.failedStep && part === lastRun.failedPart) ? null : (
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
              {failed && 'target' in failed && !repair && !code && !onApp && (
                <>
                  <p className="hint">Se a tela mudou de propósito, a IA procura o elemento novo e você aprova a troca.</p>
                  <button
                    disabled={busy}
                    onClick={() => {
                      setRepairing(true)
                      sentinel
                        .proposeRepair(test.id, ai ?? undefined)
                        .then((found) => {
                          setRepair(found)
                          setAi(null)
                        })
                        .catch(fail)
                        .finally(() => setRepairing(false))
                    }}
                  >
                    <Sparkles size={14} className={repairing ? 'pulse' : undefined} aria-hidden />{' '}
                    {repairing ? 'Procurando o elemento' : 'Propor correção com IA'}
                  </button>
                  {!repairing && (
                    <AiSelect
                      label="IA que propõe"
                      value={ai ?? taskAi(settings, 'corrigir')}
                      ideOnly={settings.ideOnly}
                      onChange={setAi}
                    />
                  )}
                  {repairing && (
                    <button className="link" onClick={() => void sentinel.stopTest(test.id)}>
                      Interromper
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </section>
      )}
      {lastRun && !lastRun.ok && lastRun.failedStep !== null && !running && (
        <FailureCause key={`causa ${lastRun.startedAt}`} id={test.id} run={lastRun} settings={settings} busy={busy} replace={replace} fail={fail} />
      )}
      {repair && failed && 'target' in failed && (
        <div className="proposal">
          <h3>
            <Wrench size={14} aria-hidden /> Correção proposta
          </h3>
          <p>
            Trocar "{failed.target.label}" por "{repair.target.label}".
          </p>
          {repair.target.element !== undefined ? (
            <p className="hint">O elemento está guardado em uma tela. A correção vale para todos os testes e fluxos que o usam.</p>
          ) : (
            repair.method && (
              <p className="hint">O elemento faz parte do fluxo "{repair.method}". A correção vale para todos os testes que o usam.</p>
            )
          )}
          <pre>{`Antes:  ${shownLocator(failed.target.selectors[0])}\nDepois: ${shownLocator(repair.target.selectors[0])}`}</pre>
          <div className="row wrap">
            <button
              className="primary"
              onClick={() =>
                sentinel
                  .applyRepair(test.id, repair)
                  .then(async (next) => {
                    replace(next)
                    setRepair(null)
                    if (repair.method || repair.target.element !== undefined) await reload()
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
      {(test.covers?.length ?? 0) > 0 && (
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
      {!onApp && (
        <details className="covers">
          <summary>
            <ChevronRight size={14} aria-hidden /> <span>Sessão do navegador</span>{' '}
            <small>{startsClean(session, opened) ? 'limpa, sem login' : embedded ? 'a do navegador embutido' : 'nova'}</small>
          </summary>
          <div className="fold-body">
            <label>
              O teste começa com
              <select
                value={session}
                disabled={busy}
                onChange={({ target }) =>
                  void sentinel
                    .setSession(test.id, target.value as TestSession)
                    .then(replace)
                    .catch(fail)
                }
              >
                {Object.entries(SESSION_LABEL).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <p className="hint">
              Na automática, um teste que faz login começa em sessão limpa, porque quem já entrou não vê a tela de login. O seu login no
              navegador embutido não muda.
            </p>
          </div>
        </details>
      )}
      <PageTimes runs={history} />
      <TestHistory runs={history} />
    </>
  )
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
              <h2>{shown.name}</h2>
              <Badge tone={state.tone}>{state.label}</Badge>
              {code?.manual && (
                <Badge tone="neutro" icon={Code}>
                  Código mantido
                </Badge>
              )}
              <div className="spacer" />
              <button className="icon" aria-label="Fechar o detalhe" {...tip('Fechar', 'fechar')} onClick={close}>
                <X size={16} />
              </button>
            </div>
            <p className="hint">
              {test.folder && `${test.folder}, `}
              {shown.feature}
              {test.viewport && !onApp && `, ${test.viewport.width} x ${test.viewport.height}`}
              {lastRun &&
                `, última execução em ${new Date(lastRun.startedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} no ${placeOf(lastRun)}${lastRun.environment ? `, em ${lastRun.environment}` : ''}${lastRun.network ? `, ${NETWORK_PHRASE[lastRun.network]}` : ''} (${seconds(lastRun.durationMs).replace(' ', '\u00a0')})`}
            </p>
            {moving && (
              <FolderForm
                folders={folders}
                initial={test.folder ?? ''}
                cancel={() => setMoving(false)}
                save={(folder) =>
                  void sentinel
                    .moveTests([test.id], folder)
                    .then(reload)
                    .then(() => setMoving(false))
                    .catch(fail)
                }
              />
            )}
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
            <>
              <button onClick={() => void sentinel.stopTest(test.id)}>
                <Square size={13} aria-hidden /> Interromper
              </button>
              {embedded && !onApp && (
                <button onClick={watch}>
                  <Eye size={14} aria-hidden /> Assistir
                </button>
              )}
            </>
          ) : (
            <button className="primary" {...tip('Executar', 'executar')} disabled={busy} onClick={() => void run().catch(fail)}>
              <Play size={14} aria-hidden /> {code ? 'Executar os passos' : 'Executar'}
            </button>
          )}
          {!onApp && (
            <select
              aria-label="Exibição"
              title="Vale para todos os testes"
              disabled={busy}
              value={(embedded ? settings.testWatch : settings.testWindow) ? 'tela' : 'fundo'}
              onChange={({ target }) => void save({ [embedded ? 'testWatch' : 'testWindow']: target.value === 'tela' })}
            >
              <option value="fundo">Em segundo plano</option>
              <option value="tela">Mostrar na tela</option>
            </select>
          )}
          <button
            disabled={busy || code !== null}
            title={code ? 'O código deste teste foi alterado fora do SentinelQA' : undefined}
            onClick={edit}
          >
            <ListOrdered size={14} aria-hidden /> Editar passos
          </button>
          <button disabled={busy || code !== null} title="Roda um passo por vez e deixa corrigir na hora" onClick={debug}>
            <StepForward size={14} aria-hidden /> Depurar
          </button>
          {!onApp && !code?.manual && (
            <button aria-pressed={showCode} onClick={() => setShowCode(!showCode)}>
              <Code size={14} aria-hidden /> {showCode ? 'Ver Gherkin' : 'Ver código'}
            </button>
          )}
          {exporting && <ExportDialog ids={[test.id]} notify={notify} close={() => setExporting(false)} />}
          <Menu label="Mais">
            <MenuItem
              icon={<Download size={14} aria-hidden />}
              onClick={() => {
                // Um teste de aplicativo só tem o Gherkin para levar.
                if (!onApp) return setExporting(true)
                void sentinel
                  .exportTest(test.id)
                  .then((file) => file && notify({ kind: 'ok', text: `Exportado em ${file}` }))
                  .catch(fail)
              }}
            >
              Exportar
            </MenuItem>
            <MenuItem
              icon={<Copy size={14} aria-hidden />}
              onClick={() =>
                void canLeave()
                  .then(async (yes) => yes && open((await sentinel.duplicateTest(test.id)).id))
                  .catch(fail)
              }
            >
              Duplicar
            </MenuItem>
            <MenuItem icon={<Pencil size={14} aria-hidden />} onClick={() => setEditing({ feature: test.feature, name: test.name })}>
              Renomear
            </MenuItem>
            <MenuItem icon={<FolderInput size={14} aria-hidden />} onClick={() => setMoving(true)}>
              Mover para pasta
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

      {project ? (
        <Tabs
          label="Partes do teste"
          tabs={[
            { title: 'Teste', content: body },
            {
              title: 'Linhagem',
              late: true,
              content: (
                <LineageTab
                  test={test}
                  bugs={bugs}
                  view={versions}
                  notify={notify}
                  openTest={(id) => void open(id)}
                  openBug={openBug}
                  openVersions={openVersions}
                />
              ),
            },
          ]}
        />
      ) : (
        body
      )}
    </section>
  )
}

interface AttemptsProps extends Pick<Props, 'report' | 'notify'> {
  id: number
  run: TestRun
  disabled: boolean
}

/** O teste precisou repetir: diz em que tentativa terminou e mostra a primeira falha, que some da lista de passos. */
function Attempts({ id, run, disabled, report, notify }: AttemptsProps) {
  const { firstFailure: first, ok } = run
  /** Na mesma parada, a falha mostrada embaixo já diz tudo. */
  const other = first !== undefined && (ok || first.failedStep !== run.failedStep || first.failedPart !== run.failedPart)
  const [image, setImage] = useState<string | null>()
  const [video, setVideo] = useState(false)
  const [watching, setWatching] = useState(false)
  useEffect(() => {
    if (!other) return
    void sentinel.failureImage(id, true).then(setImage, () => setImage(null))
    void sentinel.hasFailureVideo(id, true).then(setVideo, () => {})
  }, [id, other])
  return (
    <div className={`note attempts ${ok ? 'warn' : 'error'}`} role="group" aria-label="Tentativas">
      <TriangleAlert size={15} aria-hidden />
      <div>
        <p>
          <strong>{attemptsText(run)}.</strong>
          {other && ` Na 1ª, parou no passo ${first.failedStep + 1}: ${midSentence(first.message)}`}
        </p>
        {other && image === null && <p className="hint">A tela desta falha não está mais guardada.</p>}
        {other && (
          <div className="row wrap">
            {image && (
              <Zoom src={image} alt="Tela da primeira falha">
                <ImageIcon size={14} aria-hidden /> Ver a tela da 1ª falha
              </Zoom>
            )}
            {video && (
              <button aria-expanded={watching} onClick={() => setWatching(!watching)}>
                <Film size={14} aria-hidden /> {watching ? 'Fechar o vídeo' : 'Ver o vídeo da 1ª falha'}
              </button>
            )}
            {ok && (
              <button disabled={disabled} onClick={() => void report(true)}>
                <BugIcon size={14} aria-hidden /> Relatar bug
              </button>
            )}
          </div>
        )}
        {watching && <FailureView id={id} first notify={notify} />}
      </div>
    </div>
  )
}

/** Tela da falha e, quando houve gravação, o vídeo da execução. */
function FailureView({ id, first = false, notify }: { id: number; first?: boolean } & Pick<Props, 'notify'>) {
  const [image, setImage] = useState<string | null>(null)
  const [video, setVideo] = useState<string | null>(null)
  const [playing, setPlaying] = useState(first)
  const [cleaned, setCleaned] = useState(false)
  useEffect(() => {
    let url: string | null = null
    let gone = false
    void sentinel.failureImage(id, first).then(setImage, () => {})
    if (!first) void sentinel.failureCleaned(id).then(setCleaned, () => {})
    void sentinel.failureVideo(id, first).then(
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
  if (!image && !video) return cleaned ? <p className="hint">A tela desta falha foi apagada na limpeza.</p> : null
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
                .saveVideo(id, first)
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

const shownLocator = (selector = '') => {
  const { how, detail } = describeLocator(selector)
  return `${how}: ${detail}`
}

const needsSecret = (step: Step): boolean =>
  step.action === 'usar'
    ? (step.secret ?? []).some((name) => !step.values[name])
    : step.action === 'preencher' && !!step.secret && !step.value

const hideSecrets = ({ values, secret = [] }: UseStep): Record<string, string> =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [name, secret.includes(name) ? '' : value]))
