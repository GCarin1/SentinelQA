import { Bug as BugIcon, ClipboardPen, LayoutTemplate, ListChecks, PanelLeft, Search, Settings as SettingsIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FOUND_LABEL, searchAll, type Findable, type FoundKind } from '../../shared/search'
import { BUG_STATUS_LABEL } from '../../shared/types'
import { sentinel } from './bridge'
import { searchSettings, type SettingsSection } from './SettingsPage'
import { Modal } from './ui/Dialog'

export type Destination =
  | { to: 'pagina'; page: string }
  | { to: 'teste' | 'bug' | 'roteiro'; id: number }
  | { to: 'tela'; id: string }
  | { to: 'configuracao'; section: SettingsSection; id: string }
type Item = Findable & { go: Destination }

const ICON: Record<FoundKind, typeof Search> = { pagina: PanelLeft, teste: ListChecks, roteiro: ClipboardPen, bug: BugIcon, tela: LayoutTemplate, configuracao: SettingsIcon }

/** Busca em tudo o que está neste computador e no projeto aberto. */
export function SearchPanel({ pages, close, open }: { pages: { id: string; label: string }[]; close: () => void; open: (to: Destination) => void }) {
  const [text, setText] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [missing, setMissing] = useState(false)
  const [at, setAt] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const chosen = useRef<Destination | null>(null)

  useEffect(() => {
    const add = (load: Promise<Item[]>) =>
      load.then(
        (more) => setItems((all) => [...all, ...more]),
        // Uma parte que não abre não esconde o resto.
        () => setMissing(true),
      )
    void add(sentinel.listTests().then((all) => all.map(({ id, name, feature }) => ({ kind: 'teste', id: String(id), number: id, label: name, detail: [`Teste ${id}`, feature].filter(Boolean).join(', '), go: { to: 'teste', id } }))))
    void add(sentinel.listBugs().then((all) => all.map(({ id, title, status }) => ({ kind: 'bug', id: String(id), number: id, label: title, detail: `Bug ${id}, ${BUG_STATUS_LABEL[status].toLowerCase()}`, go: { to: 'bug', id } }))))
    void add(sentinel.listManual().then(({ scripts }) => scripts.map(({ id, title, feature }) => ({ kind: 'roteiro', id: String(id), label: title, detail: feature || 'Roteiro', go: { to: 'roteiro', id } }))))
    void add(sentinel.listScreens().then((all) => all.map(({ id, name, elements }) => ({ kind: 'tela', id, label: name, detail: elements.length === 1 ? '1 elemento' : `${elements.length} elementos`, words: elements.map((element) => element.name).join(' '), go: { to: 'tela', id } }))))
  }, [])

  const fixed = useMemo(() => pages.map(({ id, label }): Item => ({ kind: 'pagina', id, label, detail: 'Página', go: { to: 'pagina', page: id } })), [pages])
  const settings = useMemo(
    // As configurações já têm uma busca, com as palavras de cada opção.
    () => searchSettings(text).map(({ section, place, id, label }): Item => ({ kind: 'configuracao', id: `${section} ${id} ${label}`, label, detail: place, words: text, go: { to: 'configuracao', section, id } })),
    [text],
  )
  const groups = text.trim() ? searchAll(text, [...fixed, ...items, ...settings]) : [{ kind: 'pagina' as const, items: fixed, more: 0 }]
  const flat = groups.flatMap((group) => group.items)
  const current = Math.min(at, flat.length - 1)
  useEffect(() => void list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }), [current, text])
  // Fechar pelo diálogo devolve o foco antes de a página trocar.
  const leave = (to: Destination | null) => {
    chosen.current = to
    list.current?.closest('dialog')?.close()
  }
  const total = flat.length
  return (
    <Modal title="Buscar em tudo" close={() => (close(), chosen.current && open(chosen.current))}>
      <div className="search-all">
        <div className="search">
          <Search size={15} aria-hidden />
          <input
            type="search"
            autoFocus
            role="combobox"
            aria-expanded={total > 0}
            aria-controls="achados"
            aria-activedescendant={total ? `achado-${current}` : undefined}
            aria-label="Buscar em tudo"
            placeholder="Teste, bug, tela, página ou configuração"
            value={text}
            onChange={({ target }) => {
              setText(target.value)
              setAt(0)
            }}
            onKeyDown={(event) => {
              const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
              if (step && total) {
                event.preventDefault()
                setAt((current + step + total) % total)
              }
              if (event.key === 'Enter' && flat[current]) {
                event.preventDefault()
                leave(flat[current].go)
              }
              // O campo de busca apagaria o texto antes de a janela fechar.
              if (event.key === 'Escape') {
                event.preventDefault()
                leave(null)
              }
            }}
          />
        </div>
        <span className="sr-only" role="status">
          {text.trim() && (total === 1 ? '1 resultado' : `${total} resultados`)}
        </span>
        <div className="scroll found-list" id="achados" role="listbox" aria-label="Resultados" ref={list}>
          {groups.map(({ kind, items: found, more }) => {
            const Icon = ICON[kind]
            return (
              <div key={kind} role="group" aria-label={FOUND_LABEL[kind]}>
                <small aria-hidden>{FOUND_LABEL[kind]}</small>
                {found.map((item) => {
                  const index = flat.indexOf(item)
                  return (
                    <div key={item.id} id={`achado-${index}`} role="option" aria-selected={index === current} onPointerMove={() => index !== current && setAt(index)} onClick={() => leave(item.go)}>
                      <Icon size={15} aria-hidden />
                      <span>{item.label}</span>
                      <small>{item.detail}</small>
                    </div>
                  )
                })}
                {more > 0 && <p className="hint">Mais {more}. Escreva outra palavra para chegar neles.</p>}
              </div>
            )
          })}
          {!total && <p className="hint">Nada com "{text.trim()}".</p>}
          {missing && <p className="hint">Uma parte não abriu. Os resultados podem estar incompletos.</p>}
        </div>
      </div>
    </Modal>
  )
}
