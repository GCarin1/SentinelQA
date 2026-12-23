import {
  AppWindow,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Blocks,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Code,
  Copy,
  Crosshair,
  Globe,
  GripVertical,
  MousePointerClick,
  Play,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { rulesOf } from '../../shared/coverage'
import { dataNames, secretColumns } from '../../shared/data'
import { withoutDocuments } from '../../shared/documents'
import type { KnowledgeDoc } from '../../shared/knowledge'
import { callMethod, expandSteps, findMethod, isAppTest, type Method } from '../../shared/methods'
import { plain } from '../../shared/network'
import { usualAction, type ScreenElement, type SiteScreen } from '../../shared/screens'
import { gherkinLines, isAppStep, isCheck, type Step, type TestCase } from '../../shared/steps'
import type { Suite } from '../../shared/suites'
import { testsOfSuite } from '../../shared/suites'
import { parseTags } from '../../shared/tags'
import type { Settings } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { editTest, formOf, insert, insertElement, isDirty, placeOf, stepsOf, type Building } from './building'
import { codeOf } from './code'
import { ExamplesEditor } from './ExamplesEditor'
import { APP_STEPS, NEW_STEPS } from './StepEditor'
import { ElementFields, isElementStep, StepFields } from './StepFields'
import { canLeave } from './unsaved'
import { VersionChoice } from './VersionChoice'
import { Badge } from './ui/Badge'
import { confirmAction } from './ui/Dialog'
import { GherkinLine } from './ui/Gherkin'
import { Menu, MenuItem } from './ui/Menu'

interface Props {
  building: Building
  change: (next: Building) => void
  /** Sai do construtor. Quem chama já perguntou sobre o que não foi salvo. */
  close: () => void
  saved: (test: TestCase, run: boolean) => void
  /** Leva ao Navegador para gravar a partir do passo aberto. */
  record: () => void
  /** Leva ao Navegador para escolher um elemento novo. */
  pick: () => void
  tests: TestCase[]
  methods: Method[]
  screens: SiteScreen[]
  settings: Settings
  /** Há testes em execução ou uma gravação. */
  busy: boolean
  /** O teste vai para a pasta do projeto aberto. */
  inProject: boolean
  notify: (notice: Notice | null) => void
}

const CHECKS = ['ver-texto', 'nao-ver-texto']
const ACTION_LABEL = { clicar: 'Clicar', preencher: 'Preencher', selecionar: 'Selecionar', 'ver-elemento': 'Conferir' }

export function TestBuilder({
  building,
  change,
  close,
  saved,
  record,
  pick,
  tests,
  methods,
  screens,
  settings,
  busy,
  inProject,
  notify,
}: Props) {
  const [showCode, setShowCode] = useState(false)
  const [saving, setSaving] = useState(false)
  const [docs, setDocs] = useState<KnowledgeDoc[]>([])
  const lists = useId()
  useEffect(() => void sentinel.listKnowledge().then(setDocs, () => {}), [])
  const steps = stepsOf(building)
  const dirty = isDirty(building)
  /** Como o teste está gravado agora, quando alguém o mudou depois que esta edição começou. */
  const stored = building.id === null ? null : (tests.find(({ id }) => id === building.id) ?? null)
  const changed = stored && editTest(stored).saved !== building.saved ? stored : null
  const gone = building.id !== null && !stored
  const [choosing, setChoosing] = useState(false)
  const app = isAppTest({ steps }, methods)
  const { items, open, examples } = building
  const at = placeOf(building)
  const names = dataNames(settings.environments, settings.data)
  const columns = (examples?.columns ?? []).filter(Boolean)
  const add = (step: Step) => change(insert(building, [step]))
  const flows = methods.filter((method) => method.steps.some(isAppStep) === app)
  const others = (app ? APP_STEPS : NEW_STEPS).filter(({ step }) => !CHECKS.includes(step.action))
  const tags = parseTags(building.tags)
  const suites = settings.suites.filter((suite: Suite) => testsOfSuite(suite, [{ tags }]).length > 0)
  const rules = docs.flatMap(({ title, content }) => rulesOf(content).map((rule) => ({ doc: title, rule })))

  const save = async (run: boolean) => {
    const missing = !building.feature.trim() || !building.name.trim()
    if (missing) return notify({ kind: 'erro', text: 'Preencha o cenário e a funcionalidade para salvar.' })
    const checks = () => expandSteps(steps, methods).steps.some(isCheck)
    setSaving(true)
    try {
      if (steps.every((step) => step.action !== 'usar' || findMethod(methods, step.method)) && !checks()) {
        const yes = await confirmAction({
          title: 'Este teste não confere nada',
          text: 'Sem uma conferência, ele só mostra que o caminho abre. Acrescente o que deve aparecer no fim para ele apontar um defeito.',
          action: 'Salvar assim',
          cancel: 'Voltar',
          safe: true,
        })
        if (!yes) return
      }
      saved(await sentinel.saveTest(formOf(building)), run)
    } catch (error) {
      const text = messageOf(error)
      const wrong = items[Number(/^Passo (\d+):/.exec(text)?.[1]) - 1]
      if (wrong) {
        setShowCode(false)
        change({ ...building, open: wrong.key })
      }
      notify({ kind: 'erro', text })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <form
        className="register builder"
        aria-label="Construtor de teste"
        onSubmit={(event) => {
          event.preventDefault()
          void save(false)
        }}
      >
        <header className="register-head">
          <div className="row">
            <button
              type="button"
              className="icon"
              aria-label="Voltar aos testes"
              title="Voltar aos testes"
              onClick={() => void canLeave().then((yes) => yes && close())}
            >
              <ArrowLeft size={16} />
            </button>
            <h2>{building.id === null ? 'Novo teste' : `Teste ${building.id}`}</h2>
            {dirty && (
              <Badge tone="aviso" icon={CircleDot}>
                Não salvo
              </Badge>
            )}
            <div className="spacer" />
            {!app && (
              <button type="button" aria-pressed={showCode} onClick={() => setShowCode(!showCode)}>
                <Code size={14} aria-hidden /> {showCode ? 'Ver passos' : 'Ver código'}
              </button>
            )}
            {!app && (
              <button type="button" disabled={busy} title="Continua o teste usando o site, a partir do passo aberto" onClick={record}>
                <CircleDot size={14} aria-hidden /> Gravar daqui
              </button>
            )}
            <button type="button" disabled={busy || saving || changed !== null || gone} onClick={() => void save(true)}>
              <Play size={14} aria-hidden /> Salvar e executar
            </button>
          </div>
          <div className="org">
            <label className="wide">
              Cenário
              <input
                autoFocus={building.id === null && !building.name}
                placeholder="O que este teste mostra"
                value={building.name}
                onChange={({ target }) => change({ ...building, name: target.value })}
              />
            </label>
            <label>
              Funcionalidade
              <input
                list={`${lists}-f`}
                value={building.feature}
                onChange={({ target }) => change({ ...building, feature: target.value })}
              />
            </label>
            <label>
              Pasta
              <input
                list={`${lists}-p`}
                placeholder="Compras/Cupons"
                value={building.folder}
                onChange={({ target }) => change({ ...building, folder: target.value })}
              />
            </label>
            <label>
              Etiquetas
              <input
                placeholder="fumaça, regressão"
                title={suites.length ? `Entra em: ${suites.map(({ name }) => name).join(', ')}` : 'As suítes são formadas pelas etiquetas'}
                value={building.tags}
                onChange={({ target }) => change({ ...building, tags: target.value })}
              />
            </label>
            {(rules.length > 0 || building.covers.length > 0) && (
              <label>
                Regra que confere
                <select
                  value=""
                  onChange={({ target }) => {
                    const rule = rules[Number(target.value)]
                    if (rule) change({ ...building, covers: [...building.covers, rule] })
                  }}
                >
                  <option value="">
                    {building.covers.length ? `${building.covers.length} escolhida${building.covers.length > 1 ? 's' : ''}` : 'Nenhuma'}
                  </option>
                  {rules.map((item, index) =>
                    building.covers.some(({ doc, rule }) => doc === item.doc && rule === item.rule) ? null : (
                      <option key={index} value={index}>
                        {item.rule}
                      </option>
                    ),
                  )}
                </select>
              </label>
            )}
            <datalist id={`${lists}-f`}>
              {[...new Set(tests.map(({ feature }) => feature))].map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            <datalist id={`${lists}-p`}>
              {[...new Set(tests.flatMap(({ folder }) => folder || []))].map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>
          {building.covers.length > 0 && (
            <ul className="tags" aria-label="Regras que o teste confere">
              {building.covers.map((item) => (
                <li key={`${item.doc} ${item.rule}`} title={item.doc}>
                  <span>{item.rule}</span>
                  <button
                    type="button"
                    aria-label={`Desligar da regra ${item.rule}`}
                    onClick={() => change({ ...building, covers: building.covers.filter((cover) => cover !== item) })}
                  >
                    <X size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(changed || gone) && (
            <div className="changed-bar" role="status">
              <TriangleAlert size={16} aria-hidden />
              <div>
                <strong>{gone ? 'Este teste foi apagado enquanto você editava' : 'Este teste mudou enquanto você editava'}</strong>
                <small>
                  Sua edição continua aqui. {gone ? 'Você pode guardá-la como um teste novo.' : 'Escolha qual versão fica antes de salvar.'}
                </small>
              </div>
              {gone ? (
                <button type="button" onClick={() => change({ ...building, id: null, saved: '' })}>
                  Continuar como teste novo
                </button>
              ) : (
                <button type="button" onClick={() => setChoosing(true)}>
                  Comparar e escolher
                </button>
              )}
            </div>
          )}
        </header>
        <div className={app ? 'build app-test' : 'build'}>
          <div className="work">
            <div className="scroll pane">
              {showCode ? (
                <pre className="code">
                  {codeOf(
                    { feature: building.feature, name: building.name, steps, examples, tags, viewport: null },
                    methods,
                    names,
                    settings.mask,
                  )}
                </pre>
              ) : (
                <>
                  <StepCards
                    building={building}
                    change={change}
                    methods={methods}
                    screens={screens}
                    names={[...columns, ...names]}
                    mask={settings.mask}
                  />
                  {items.length === 0 && (
                    <div className="first-step">
                      <p className="hint">Nenhum passo ainda. Um teste começa abrindo uma página do sistema.</p>
                      <button type="button" onClick={() => add({ action: 'abrir', url: settings.lastUrl })}>
                        <Globe size={14} aria-hidden /> {settings.lastUrl ? `Começar em ${settings.lastUrl}` : 'Começar por um endereço'}
                      </button>
                    </div>
                  )}
                  <section className="examples-box" aria-label="Exemplos">
                    <div className="row">
                      <h3>Exemplos</h3>
                      <small>
                        O teste roda uma vez por linha. Escreva o nome da coluna entre {'< >'} no valor de um passo
                        {names.length > 0 && `, que também pode usar: ${names.map((name) => `<${name}>`).join(', ')}`}.
                      </small>
                      <div className="spacer" />
                      {examples ? (
                        <button type="button" className="link" onClick={() => change({ ...building, examples: null })}>
                          Tirar exemplos
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="link"
                          onClick={() => change({ ...building, examples: { columns: [''], rows: [['']] } })}
                        >
                          Usar exemplos
                        </button>
                      )}
                    </div>
                    {examples && (
                      <ExamplesEditor
                        examples={examples}
                        hidden={secretColumns({ steps, examples })}
                        change={(table) => change({ ...building, examples: table })}
                      />
                    )}
                  </section>
                </>
              )}
            </div>
            <div
              className="adds"
              role="group"
              aria-label={items.length === 0 ? 'Acrescentar o primeiro passo' : `Acrescentar depois do passo ${at}`}
            >
              <span className="hint">{items.length === 0 ? 'Acrescentar o primeiro passo' : `Acrescentar depois do passo ${at}`}</span>
              {!app && (
                <button type="button" onClick={() => add({ action: 'clicar', target: { label: '', selectors: [] } })}>
                  <MousePointerClick size={14} aria-hidden /> Ação
                </button>
              )}
              <Menu label="Conferência" icon={<CheckCheck size={14} aria-hidden />}>
                <MenuItem onClick={() => add({ action: 'ver-texto', value: '' })}>Um texto aparece</MenuItem>
                <MenuItem onClick={() => add({ action: 'nao-ver-texto', value: '' })}>Um texto não aparece</MenuItem>
                {!app && (
                  <MenuItem onClick={() => add({ action: 'ver-elemento', target: { label: '', selectors: [] } })}>
                    Um elemento aparece
                  </MenuItem>
                )}
              </Menu>
              {flows.length > 0 && (
                <Menu label="Fluxo" icon={<Blocks size={14} aria-hidden />}>
                  {flows.map(({ name, params }) => (
                    <MenuItem
                      key={name}
                      onClick={() => add(callMethod(methods, name, Object.fromEntries(params.map((param) => [param, '']))))}
                    >
                      {name}
                    </MenuItem>
                  ))}
                </Menu>
              )}
              <Menu label="Mais" icon={<Plus size={14} aria-hidden />}>
                {others.map(({ label, step }) => (
                  <MenuItem key={label} onClick={() => add(step)}>
                    {label}
                  </MenuItem>
                ))}
              </Menu>
            </div>
            <footer className="foot">
              <button className="primary" disabled={saving || changed !== null || gone || (building.id !== null && !dirty)}>
                Salvar teste
              </button>
              <button type="button" onClick={() => void canLeave().then((yes) => yes && close())}>
                Cancelar
              </button>
              <span className="hint">
                {changed || gone
                  ? 'Salvar volta depois da escolha acima.'
                  : building.id !== null && dirty
                    ? 'Mudar os passos apaga o último resultado, que era do teste anterior.'
                    : inProject
                      ? 'O teste é gravado na pasta do projeto.'
                      : 'O teste fica neste computador.'}
              </span>
            </footer>
          </div>
          {!app && (
            <Catalog
              screens={screens}
              used={items.find(({ key }) => key === open)?.step}
              next={at + 1}
              busy={busy}
              choose={(element) => change(insertElement(building, element))}
              pick={pick}
            />
          )}
        </div>
      </form>
      {changed && choosing && (
        <VersionChoice building={building} test={changed} change={change} close={() => setChoosing(false)} notify={notify} />
      )}
    </>
  )
}

interface CardsProps {
  building: Building
  change: (next: Building) => void
  methods: Method[]
  screens: SiteScreen[]
  names: string[]
  mask: boolean
}

function StepCards({ building, change, methods, screens, names, mask }: CardsProps) {
  const { items, open } = building
  const steps = stepsOf(building)
  const lines = gherkinLines(mask ? withoutDocuments({ steps }).test.steps : steps)
  const list = useRef<HTMLOListElement>(null)
  /** Passo que recebe o foco depois de mudar de lugar. */
  const follow = useRef<number | null>(null)
  const [dragged, setDragged] = useState<number | null>(null)
  const headOf = (key: number) => list.current?.querySelector<HTMLElement>(`[data-step="${key}"]`)
  useLayoutEffect(() => {
    if (follow.current !== null) headOf(follow.current)?.focus()
    follow.current = null
  }, [items])
  // Um passo novo pode nascer fora da área visível.
  useEffect(() => {
    if (open !== null) headOf(open)?.closest('li')?.scrollIntoView({ block: 'nearest' })
  }, [open])
  const screenOf = (step: Step) =>
    'target' in step && step.target.element !== undefined
      ? screens.find(({ elements }) => elements.some(({ id }) => id === step.target.element))
      : undefined
  const move = (from: number, to: number) => {
    const item = items[from]
    if (!item || to < 0 || to >= items.length || from === to) return
    follow.current = item.key
    change({ ...building, items: items.toSpliced(from, 1).toSpliced(to, 0, item) })
  }
  const toggle = (key: number) => change({ ...building, open: open === key ? null : key })
  const onKey = (event: KeyboardEvent, index: number, key: number) => {
    if (event.key === 'Escape' && open === key) {
      event.preventDefault()
      toggle(key)
    } else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault()
      move(index, index + (event.key === 'ArrowUp' ? -1 : 1))
    }
  }
  return (
    <ol className="step-cards" aria-label="Passos" ref={list}>
      {items.map(({ key, step }, index) => {
        const isOpen = key === open
        const set = (next: Step) => change({ ...building, items: items.with(index, { key, step: next }) })
        const screen = screenOf(step)
        const flow = step.action === 'usar' ? findMethod(methods, step.method) : undefined
        const near = steps.slice(0, index).findLast((item) => screenOf(item))
        return (
          <li
            key={key}
            className={[isOpen && 'open', dragged === key && 'dragged'].filter(Boolean).join(' ') || undefined}
            onDragOver={(event) => dragged !== null && event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              move(
                items.findIndex((item) => item.key === dragged),
                index,
              )
              setDragged(null)
            }}
          >
            <div className="line">
              <span
                className="grip"
                title="Arraste para mudar a ordem"
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move'
                  setDragged(key)
                }}
                onDragEnd={() => setDragged(null)}
              >
                <GripVertical size={14} aria-hidden />
              </span>
              <span className="n" aria-hidden>
                {index + 1}
              </span>
              <button
                type="button"
                className="say"
                data-step={key}
                aria-expanded={isOpen}
                title="Alt e as setas mudam a ordem"
                onKeyDown={(event) => onKey(event, index, key)}
                onClick={() => toggle(key)}
              >
                <span>
                  <GherkinLine text={lines[index]!} />
                </span>
              </button>
              {screen ? (
                <span className="from">
                  <AppWindow size={13} aria-hidden /> <span>{screen.name}</span>
                </span>
              ) : flow ? (
                <span className="from">
                  <Blocks size={13} aria-hidden /> <span>Fluxo, {flow.steps.length === 1 ? '1 passo' : `${flow.steps.length} passos`}</span>
                </span>
              ) : (
                <span />
              )}
              <Menu label={`Opções do passo ${index + 1}`} compact>
                <MenuItem icon={<ArrowUp size={14} aria-hidden />} disabled={index === 0} onClick={() => move(index, index - 1)}>
                  Subir
                </MenuItem>
                <MenuItem
                  icon={<ArrowDown size={14} aria-hidden />}
                  disabled={index === items.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  Descer
                </MenuItem>
                <MenuItem
                  icon={<Copy size={14} aria-hidden />}
                  onClick={() => change(insert({ ...building, open: key }, [structuredClone(step)]))}
                >
                  Duplicar
                </MenuItem>
                <MenuItem
                  icon={<Trash2 size={14} aria-hidden />}
                  danger
                  onClick={() => change({ ...building, items: items.toSpliced(index, 1), open: isOpen ? null : open })}
                >
                  Tirar
                </MenuItem>
              </Menu>
            </div>
            {isOpen && (
              <div className="edit" onKeyDown={(event) => event.key === 'Escape' && (headOf(key)?.focus(), toggle(key))}>
                {isElementStep(step) && !isAppStep(step) ? (
                  screens.length > 0 || step.target.selectors.length > 0 ? (
                    <ElementFields step={step} screens={screens} near={near && screenOf(near)?.id} names={names} change={set} />
                  ) : (
                    <p className="hint">Nenhuma tela guardada ainda. Use "Pegar elemento novo no site", à direita, e clique no elemento.</p>
                  )
                ) : (
                  <StepFields step={step} change={set} />
                )}
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

interface CatalogProps {
  screens: SiteScreen[]
  used: Step | undefined
  /** Número que o passo novo terá. */
  next: number
  busy: boolean
  choose: (element: ScreenElement) => void
  pick: () => void
}

/** Telas e elementos guardados. Um clique vira passo, com a ação que se costuma fazer nele. */
function Catalog({ screens, used, next, busy, choose, pick }: CatalogProps) {
  const [search, setSearch] = useState('')
  const [unfolded, setUnfolded] = useState<string[]>(screens[0] ? [screens[0].id] : [])
  const wanted = plain(search.trim())
  const current = used && 'target' in used ? used.target.element : undefined
  const shown = screens
    .map((screen) => ({
      ...screen,
      elements:
        wanted && !plain(screen.name).includes(wanted)
          ? screen.elements.filter(({ name }) => plain(name).includes(wanted))
          : screen.elements,
    }))
    .filter(({ elements }) => !wanted || elements.length > 0)
  return (
    <aside className="rail" aria-label="Peças do projeto">
      <header>
        <h3>Elementos</h3>
        <label className="search">
          <Search size={14} aria-hidden />
          <input
            type="search"
            aria-label="Buscar elemento"
            placeholder={screens.length === 1 ? 'Buscar em 1 tela' : `Buscar em ${screens.length} telas`}
            value={search}
            onChange={({ target }) => setSearch(target.value)}
          />
        </label>
      </header>
      <div className="scroll">
        {screens.length === 0 && (
          <p className="hint pad">Os elementos que você pegar no site ficam guardados aqui, com nome, para usar em qualquer teste.</p>
        )}
        {screens.length > 0 && shown.length === 0 && <p className="hint pad">Nenhum elemento com este nome.</p>}
        {shown.map(({ id, name, elements }) => {
          const isOpen = wanted !== '' || unfolded.includes(id)
          return (
            <section key={id} aria-label={name}>
              <button
                type="button"
                className="scr"
                aria-expanded={isOpen}
                onClick={() => setUnfolded(unfolded.includes(id) ? unfolded.filter((item) => item !== id) : [...unfolded, id])}
              >
                {isOpen ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
                <span>{name}</span>
                <small>{elements.length === 1 ? '1 elemento' : `${elements.length} elementos`}</small>
              </button>
              {isOpen &&
                elements.map((element) => (
                  <button
                    key={element.id}
                    type="button"
                    className="el"
                    aria-current={element.id === current ? 'true' : undefined}
                    onClick={() => choose(element)}
                  >
                    <span>{element.name}</span> <small>{ACTION_LABEL[usualAction(element.kind)]}</small>
                  </button>
                ))}
            </section>
          )
        })}
      </div>
      <footer>
        <small>O elemento clicado vira o passo {next}.</small>
        <button type="button" disabled={busy} onClick={pick}>
          <Crosshair size={14} aria-hidden /> Pegar elemento novo no site
        </button>
      </footer>
    </aside>
  )
}
