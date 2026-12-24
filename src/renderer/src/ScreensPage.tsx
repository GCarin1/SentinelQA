import { AppWindow, Crosshair, Eye, FolderTree, Pencil, ScanSearch, Search, Trash2, TriangleAlert, X } from 'lucide-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { describeLocator } from '../../shared/locators'
import { plain } from '../../shared/network'
import type { Method } from '../../shared/methods'
import {
  elementUses,
  freeName,
  kindName,
  NAME_LIMIT,
  STATUS_LABEL,
  withElements,
  type ElementStatus,
  type ElementUse,
  type PickedElement,
  type ScreenElement,
  type ScreenProposal,
  type SiteScreen,
} from '../../shared/screens'
import type { TestCase } from '../../shared/steps'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { canLeave, useUnsaved } from './unsaved'
import { useTip } from './shortcuts'
import { codeState, ProjectCode } from './ProjectCode'
import type { ProjectView } from '../../shared/types'
import { Badge, type Tone } from './ui/Badge'
import { confirmAction } from './ui/Dialog'
import { EmptyState } from './ui/EmptyState'
import { Menu, MenuItem } from './ui/Menu'
import { ago } from './ui/time'

const TONE: Record<ElementStatus, Tone> = { estavel: 'ok', fragil: 'aviso', 'nao-achado': 'erro' }

export interface ScreenPlace {
  screen: string | null
  element: string | null
}

interface Props {
  screens: SiteScreen[]
  setScreens: (screens: SiteScreen[]) => void
  tests: TestCase[]
  methods: Method[]
  /** Há testes em execução: as telas esperam. */
  busy: boolean
  views: ReactNode
  project: ProjectView | null
  place: ScreenPlace
  setPlace: (place: ScreenPlace) => void
  reload: () => Promise<void>
  /** Leva ao Navegador, espera o clique e volta com o elemento. */
  pick: (title: string, use: (picked: PickedElement) => Promise<void>) => void
  /** Leva ao Navegador com o elemento em destaque. */
  show: (title: string, selectors: string[]) => void
  notify: (notice: Notice | null) => void
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

export function ScreensPage({
  screens,
  setScreens,
  tests,
  methods,
  busy,
  views,
  project,
  place,
  setPlace,
  reload,
  pick,
  show,
  notify,
}: Props) {
  const tip = useTip()
  const [search, setSearch] = useState('')
  /** Escolha aberta: o que os testes já usam ou o que há na página aberta. */
  const [choosing, setChoosing] = useState<{ from: 'testes' | 'pagina'; title: string; proposals: ScreenProposal[] } | null>(null)
  const [pending, setPending] = useState<ScreenProposal[]>([])
  const [working, setWorking] = useState(false)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  useEffect(() => void sentinel.proposeScreens().then(setPending, () => {}), [screens, tests])
  const uses = elementUses(tests, methods)
  const wanted = plain(search.trim())
  const listed = screens.filter(({ name, elements }) => plain([name, ...elements.map((item) => item.name)].join(' ')).includes(wanted))
  const screen = listed.find(({ id }) => id === place.screen) ?? listed[0]
  const code = codeState(project, (item) => item.kind === 'tela' && item.id === screen?.id)
  const element = screen?.elements.find(({ id }) => id === place.element)
  /** Devolve se deu certo: com erro, o formulário continua como estava. */
  const act = async (work: () => Promise<void>): Promise<boolean> => {
    setWorking(true)
    const done = await work().then(
      () => true,
      (error) => (fail(error), false),
    )
    setWorking(false)
    return done
  }
  const store = async (next: SiteScreen, confirmed = false) => {
    setScreens(await sentinel.saveScreen(next, confirmed))
    await reload()
  }

  const fromPage = (target?: SiteScreen) =>
    act(async () => {
      const page = await sentinel.pageElements()
      const known = target ?? screens.find(({ url }) => url === page.url)
      if (known && known.url && known.url !== page.url)
        throw new Error(`O navegador está em ${page.url}. Abra ${known.url} para pegar os elementos da tela ${known.name}.`)
      const { screen: full } = withElements(known ? [known] : [], page.url, page.name, page.elements)
      const fresh = full.elements.filter(({ id }) => !id)
      if (!fresh.length)
        return notify({
          kind: 'ok',
          text: known ? `A tela ${known.name} já tem os elementos desta página.` : 'Nenhum elemento encontrado nesta página.',
        })
      setChoosing({
        from: 'pagina',
        title: known ? `Pegar elementos de ${known.name}` : 'Criar tela pelo site',
        proposals: [
          {
            screen: known?.id ?? null,
            name:
              known?.name ??
              freeName(
                page.name,
                screens.map(({ name }) => name),
              ),
            url: page.url,
            elements: fresh.map(({ name, kind, selectors }) => ({ id: null, name, kind, selectors, uses: 0 })),
          },
        ],
      })
    })

  const create = (chosen: ScreenProposal[]) =>
    act(async () => {
      if (choosing?.from === 'testes') {
        const { screens: next, changed } = await sentinel.confirmScreens(chosen)
        setScreens(next)
        await reload()
        notify({ kind: 'ok', text: `Telas criadas. ${plural(changed, 'teste aponta', 'testes apontam')} para elas agora.` })
      } else {
        const [{ screen: id, name, url, elements }] = chosen as [ScreenProposal]
        const known = screens.find((item) => item.id === id)
        await store({
          id: id ?? '',
          name,
          url,
          elements: [
            ...(known?.elements ?? []),
            ...elements.map((item) => ({
              id: '',
              name: item.name,
              kind: item.kind,
              selectors: item.selectors,
              status: null,
              checkedAt: null,
            })),
          ],
        })
        setPlace({ screen: (await sentinel.listScreens()).find((item) => item.name === name)?.id ?? null, element: null })
      }
      setChoosing(null)
    })

  const organize = pending.length > 0 && (
    <button disabled={busy || working} onClick={() => setChoosing({ from: 'testes', title: 'Organizar em telas', proposals: pending })}>
      <FolderTree size={14} aria-hidden /> Organizar em telas
    </button>
  )

  const remove = async (what: SiteScreen | ScreenElement) => {
    const found =
      'elements' in what ? what.elements.flatMap(({ id }) => uses.get(id) ?? []) : [uses.get(what.id)].flatMap((use) => use ?? [])
    const items = namesOf(found)
    const yes = await confirmAction({
      title: `Excluir "${what.name}"?`,
      text: items.length
        ? `${items.length === 1 ? 'Este item depende' : 'Estes itens dependem'} dele. Os passos continuam com a última forma de achar, mas deixam de acompanhar as correções.`
        : 'Nenhum teste ou fluxo usa.',
      items,
      action: items.length ? 'Excluir mesmo assim' : 'Excluir',
    })
    if (!yes || !screen) return
    await act(async () => {
      if ('elements' in what) {
        setScreens(await sentinel.deleteScreen(what.id, true))
        await reload()
      } else await store({ ...screen, elements: screen.elements.filter(({ id }) => id !== what.id) }, true)
      setPlace({ screen: 'elements' in what ? null : screen.id, element: null })
    })
  }

  if (choosing) {
    return <Chooser {...choosing} busy={busy || working} cancel={() => setChoosing(null)} create={(chosen) => void create(chosen)} />
  }
  return (
    <div className="register">
      <header className="register-head">
        <div className="row">
          <h2>Testes</h2>
          {views}
          {screens.length > 0 && (
            <label className="search">
              <Search size={14} aria-hidden />
              <input
                type="search"
                {...tip('Buscar', 'buscar')}
                aria-label="Buscar tela ou elemento"
                placeholder="Buscar tela ou elemento"
                value={search}
                onChange={({ target }) => setSearch(target.value)}
              />
            </label>
          )}
          <div className="spacer" />
          {screens.length > 0 && organize}
          {screens.length > 0 && (
            <button className="primary" disabled={busy || working} onClick={() => void fromPage()}>
              <Crosshair size={14} aria-hidden /> Criar tela pelo site
            </button>
          )}
          <Menu label="Mais">
            <MenuItem
              icon={<AppWindow size={14} aria-hidden />}
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  const name = freeName(
                    'Nova tela',
                    screens.map((item) => item.name),
                  )
                  await store({ id: '', name, url: '', elements: [] })
                  setSearch('')
                  setPlace({ screen: (await sentinel.listScreens()).find((item) => item.name === name)!.id, element: null })
                })
              }
            >
              Criar tela vazia
            </MenuItem>
          </Menu>
        </div>
      </header>
      {screens.length === 0 ? (
        <EmptyState
          Icon={AppWindow}
          title="Nenhuma tela guardada"
          text="Uma tela guarda os elementos do sistema com nome, para você montar testes escolhendo em vez de escrever. Quando o sistema muda, a correção em um elemento vale para todos os testes que o usam."
        >
          <button className="primary" disabled={busy || working} onClick={() => void fromPage()}>
            Criar tela pelo site
          </button>
          {organize}
        </EmptyState>
      ) : (
        <div className={element ? 'screen-map open' : 'screen-map'}>
          <ul className="bug-list scroll" aria-label="Telas">
            {listed.map((item) => {
              const users = namesOf(item.elements.flatMap(({ id }) => uses.get(id) ?? [])).length
              const missing = item.elements.filter(({ status }) => status === 'nao-achado').length
              const fragile = item.elements.filter(({ status }) => status === 'fragil').length
              return (
                <li key={item.id}>
                  <button aria-current={item === screen ? 'true' : undefined} onClick={() => item !== screen && void canLeave().then((yes) => yes && setPlace({ screen: item.id, element: null }))}>
                    <AppWindow size={15} aria-hidden />
                    <div>
                      <span>{item.name}</span>
                      <small>
                        {plural(item.elements.length, 'elemento', 'elementos')}, {users ? `${users} em uso` : 'sem uso'}
                      </small>
                      {missing > 0 ? (
                        <small className="error-text">{plural(missing, 'não achado', 'não achados')}</small>
                      ) : (
                        fragile > 0 && <small className="warning-text">{plural(fragile, 'frágil', 'frágeis')}</small>
                      )}
                    </div>
                  </button>
                </li>
              )
            })}
            {listed.length === 0 && <li className="hint pad">Nada com este nome.</li>}
          </ul>
          {screen && (
            <ScreenDetail
              key={screen.id}
              screen={screen}
              selected={element?.id ?? null}
              uses={uses}
              code={code && <ProjectCode state={code} notify={notify} />}
              busy={busy || working || code !== null}
              select={(id) => id !== element?.id && void canLeave('o elemento').then((yes) => yes && setPlace({ screen: screen.id, element: id }))}
              check={() => act(async () => setScreens(await sentinel.checkScreen(screen.id)))}
              grab={() => fromPage(screen)}
              save={(next) => act(() => store(next))}
              remove={() => void remove(screen)}
              repick={(item) => pick(`Escolher de novo "${item.name}"`, (picked) => repick(screen, item, picked))}
            />
          )}
          {screen && element && (
            <ElementPanel
              key={element.id}
              element={element}
              use={uses.get(element.id)}
              busy={busy || working || code !== null}
              close={() => void canLeave('o elemento').then((yes) => yes && setPlace({ screen: screen.id, element: null }))}
              save={(next) =>
                act(async () => {
                  await store({ ...screen, elements: screen.elements.map((item) => (item.id === next.id ? next : item)) })
                  notify({ kind: 'ok', text: 'Elemento salvo. A mudança já vale para os testes que o usam.' })
                })
              }
              show={(selectors) => show(`"${element.name}" na página`, selectors)}
              repick={() => pick(`Escolher de novo "${element.name}"`, (picked) => repick(screen, element, picked))}
              remove={() => void remove(element)}
            />
          )}
        </div>
      )}
    </div>
  )

  async function repick(owner: SiteScreen, item: ScreenElement, { element: found }: PickedElement): Promise<void> {
    await sentinel.saveScreen({
      ...owner,
      elements: owner.elements.map((other) =>
        other.id === item.id
          ? { ...other, kind: found.kind, selectors: found.selectors, status: found.status, checkedAt: new Date().toISOString() }
          : other,
      ),
    })
    notify({ kind: 'ok', text: `"${item.name}" foi atualizado nos testes que o usam. Execute para conferir.` })
  }
}

const namesOf = (uses: ElementUse[]): string[] => [
  ...new Set([
    ...uses.flatMap(({ tests }) => tests.map(({ id, name }) => `Teste ${id}: ${name}`)),
    ...uses.flatMap(({ methods }) => methods.map((name) => `Fluxo: ${name}`)),
  ]),
]

interface DetailProps {
  screen: SiteScreen
  selected: string | null
  uses: Map<string, ElementUse>
  /** Aviso sobre o código da tela, quando ela não pode ser editada. */
  code: ReactNode
  busy: boolean
  select: (id: string) => void
  check: () => Promise<unknown>
  grab: () => Promise<unknown>
  save: (screen: SiteScreen) => Promise<boolean>
  remove: () => void
  repick: (element: ScreenElement) => void
}

function ScreenDetail({ screen, selected, uses, code, busy, select, check, grab, save, remove, repick }: DetailProps) {
  const [renaming, setRenaming] = useState<{ name: string; url: string } | null>(null)
  useUnsaved('o novo nome', renaming !== null && (renaming.name !== screen.name || renaming.url !== screen.url))
  const missing = screen.elements.find(({ status }) => status === 'nao-achado')
  return (
    <section className="screen-detail scroll" aria-label={`Tela ${screen.name}`}>
      {renaming ? (
        <form
          className="row wrap"
          onSubmit={(event) => {
            event.preventDefault()
            void save({ ...screen, ...renaming }).then((done) => done && setRenaming(null))
          }}
        >
          <label>
            Nome da tela
            <input autoFocus maxLength={NAME_LIMIT} value={renaming.name} onChange={({ target }) => setRenaming({ ...renaming, name: target.value })} />
          </label>
          <label>
            Abre em
            <input
              placeholder="/carrinho"
              value={renaming.url}
              onChange={({ target }) => setRenaming({ ...renaming, url: target.value })}
            />
          </label>
          <button className="primary">Salvar tela</button>
          <button type="button" onClick={() => setRenaming(null)}>
            Cancelar
          </button>
        </form>
      ) : (
        <header className="row wrap">
          <div>
            <h2>{screen.name}</h2>
            <small>{screen.url ? `Abre em ${screen.url}` : 'Sem endereço'}</small>
          </div>
          <div className="spacer" />
          <button
            disabled={busy || !screen.elements.length}
            title="Confere cada elemento na página aberta no Navegador"
            onClick={() => void check()}
          >
            <ScanSearch size={14} aria-hidden /> Conferir no site
          </button>
          <button disabled={busy} onClick={() => void grab()}>
            <Crosshair size={14} aria-hidden /> Pegar elementos
          </button>
          <Menu label="Mais da tela" compact>
            <MenuItem
              icon={<Pencil size={14} aria-hidden />}
              disabled={busy}
              onClick={() => setRenaming({ name: screen.name, url: screen.url })}
            >
              Renomear tela
            </MenuItem>
            <MenuItem icon={<Trash2 size={14} aria-hidden />} danger disabled={busy} onClick={remove}>
              Excluir tela
            </MenuItem>
          </Menu>
        </header>
      )}
      {code}
      {missing && (
        <div className="note error">
          <TriangleAlert size={16} aria-hidden />
          <div>
            <p>
              <strong>"{missing.name}" não foi achado na última conferência</strong>
              {missing.checkedAt && `, ${ago(missing.checkedAt)}`}.
            </p>
            <button className="link" disabled={busy} onClick={() => repick(missing)}>
              Escolher "{missing.name}" de novo no site
            </button>
          </div>
        </div>
      )}
      {screen.elements.length === 0 ? (
        <p className="hint">Esta tela ainda não tem elementos. Abra a página no Navegador e use Pegar elementos.</p>
      ) : (
        <table className="elements">
          <thead>
            <tr>
              <th>Elemento</th>
              <th>Tipo</th>
              <th>Como é achado</th>
              <th>Testes</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {screen.elements.map(({ id, name, kind, selectors, status }) => (
              <tr key={id} className={id === selected ? 'selected' : undefined}>
                <td>
                  <button className="link" aria-current={id === selected ? 'true' : undefined} onClick={() => select(id)}>
                    {name}
                  </button>
                </td>
                <td>{kindName(kind)}</td>
                <td>{describeLocator(selectors[0]!).how}</td>
                <td>{uses.get(id)?.tests.length || <small>sem uso</small>}</td>
                <td>{status ? <Badge tone={TONE[status]}>{STATUS_LABEL[status]}</Badge> : <Badge tone="neutro">Não conferido</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

interface PanelProps {
  element: ScreenElement
  use: ElementUse | undefined
  busy: boolean
  close: () => void
  save: (element: ScreenElement) => Promise<unknown>
  show: (selectors: string[]) => void
  repick: () => void
  remove: () => void
}

function ElementPanel({ element, use, busy, close, save, show, repick, remove }: PanelProps) {
  const [name, setName] = useState(element.name)
  const [first, setFirst] = useState(element.selectors[0]!)
  const group = useId()
  const selectors = [first, ...element.selectors.filter((item) => item !== first)]
  const changed = name.trim() !== element.name || first !== element.selectors[0]
  useUnsaved('o elemento', changed)
  const count = use?.tests.length ?? 0
  return (
    <aside className="element-panel scroll" aria-label={element.name}>
      <header className="row">
        <h2>{element.name}</h2>
        <button className="icon" aria-label="Fechar" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void save({
            ...element,
            name,
            selectors,
            // Outra forma de achar precisa ser conferida de novo.
            ...(first === element.selectors[0] ? {} : { status: null, checkedAt: null }),
          })
        }}
      >
        <label>
          Nome usado nos testes
          <input maxLength={NAME_LIMIT} value={name} onChange={({ target }) => setName(target.value)} />
        </label>
        <small>
          {count
            ? `Mudar aqui atualiza ${count === 1 ? 'o teste que usa' : `os ${count} testes que usam`} este elemento.`
            : 'Nenhum teste usa ainda.'}
        </small>
        <fieldset className="ways">
          <legend>Como o teste acha este elemento</legend>
          {element.selectors.map((selector, index) => {
            const { how, detail, fragile } = describeLocator(selector)
            return (
              <label key={selector} className={selector === first ? 'on' : undefined}>
                <input type="radio" name={group} checked={selector === first} onChange={() => setFirst(selector)} />
                <strong>{how}</strong>
                {fragile ? <Badge tone="aviso">Frágil</Badge> : index === 0 && <Badge tone="ok">Recomendado</Badge>}
                <code>{detail}</code>
              </label>
            )
          })}
        </fieldset>
        <div className="row wrap">
          <button className="primary" disabled={busy || !changed || !name.trim()}>
            Salvar elemento
          </button>
          <button type="button" disabled={busy} onClick={() => show(selectors)}>
            <Eye size={14} aria-hidden /> Mostrar no site
          </button>
        </div>
      </form>
      <div className="row wrap">
        <button className="link" disabled={busy} onClick={repick}>
          Escolher de novo no site
        </button>
        <button className="link danger" disabled={busy} onClick={remove}>
          Excluir elemento
        </button>
      </div>
      {use && (use.tests.length > 0 || use.methods.length > 0) && (
        <section>
          <h3>Onde é usado</h3>
          <ul>
            {namesOf([use]).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  )
}

interface ChooserProps {
  from: 'testes' | 'pagina'
  title: string
  proposals: ScreenProposal[]
  busy: boolean
  cancel: () => void
  create: (chosen: ScreenProposal[]) => void
}

/** A pessoa escolhe o que entra em cada tela. Nada muda antes de confirmar. */
function Chooser({ from, title, proposals, busy, cancel, create }: ChooserProps) {
  const [names, setNames] = useState(() => proposals.map(({ name }) => name))
  const [off, setOff] = useState<string[]>([])
  const count = proposals.flatMap(({ elements }) => elements).length - off.length
  const flip = (keys: string[], on: boolean) => setOff(on ? off.filter((key) => !keys.includes(key)) : [...new Set([...off, ...keys])])
  return (
    <form
      className="register chooser"
      aria-label={title}
      onSubmit={(event) => {
        event.preventDefault()
        create(
          proposals.flatMap((proposal, at) => {
            const elements = proposal.elements.filter((_, index) => !off.includes(`${at} ${index}`))
            return elements.length ? [{ ...proposal, name: names[at]!, elements }] : []
          }),
        )
      }}
    >
      <header className="register-head">
        <h2>{title}</h2>
        <p className="hint">
          {from === 'testes'
            ? 'Estes elementos já estão nos seus testes. Escolha os que quer guardar em telas. O que cada teste faz continua igual, e nada muda antes de confirmar.'
            : 'Escolha os elementos que interessam aos testes. Dá para acrescentar outros depois.'}
        </p>
      </header>
      <div className="scroll">
        {proposals.map(({ screen, url, elements }, at) => {
          const keys = elements.map((_, index) => `${at} ${index}`)
          const all = keys.every((key) => !off.includes(key))
          return (
            <fieldset key={at}>
              <legend className="sr-only">{names[at]}</legend>
              <div className="row wrap">
                {screen ? (
                  <h3>{names[at]}</h3>
                ) : (
                  <label>
                    Nome da tela
                    <input value={names[at]} onChange={({ target }) => setNames(names.with(at, target.value))} />
                  </label>
                )}
                <small>{url || 'Sem endereço'}</small>
                <div className="spacer" />
                <button type="button" className="link" onClick={() => flip(keys, !all)}>
                  {all ? 'Desmarcar todos' : 'Marcar todos'}
                </button>
              </div>
              <ul>
                {elements.map(({ name, kind, selectors, uses }, index) => {
                  const { how, fragile } = describeLocator(selectors[0]!)
                  return (
                    <li key={index}>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={!off.includes(keys[index]!)}
                          onChange={({ target }) => flip([keys[index]!], target.checked)}
                        />
                        <span>{name}</span>
                      </label>
                      <small>
                        {kindName(kind)}, {how.toLowerCase()}
                        {uses > 0 && `, ${plural(uses, 'uso', 'usos')}`}
                      </small>
                      {fragile && <Badge tone="aviso">Frágil</Badge>}
                    </li>
                  )
                })}
              </ul>
            </fieldset>
          )
        })}
      </div>
      <footer className="foot">
        <button className="primary" disabled={busy || count === 0 || names.some((name) => !name.trim())}>
          {proposals.every(({ screen }) => screen) ? 'Acrescentar escolhidos' : 'Criar telas escolhidas'}
        </button>
        <button type="button" onClick={cancel}>
          Cancelar
        </button>
        <span className="hint">{count === 1 ? '1 elemento escolhido' : `${count} elementos escolhidos`}</span>
      </footer>
    </form>
  )
}
