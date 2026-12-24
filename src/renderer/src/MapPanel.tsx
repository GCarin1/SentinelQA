import { Check, Copy, FolderDown, Pencil, Plus, Square, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { locatorOf, type AppMap, type MappedElement, type MappedScreen } from '../../shared/android'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { useUnsaved } from './unsaved'
import { confirmAction } from './ui/Dialog'

interface Props {
  map: AppMap
  folder: string | null
  connected: boolean
  act: (work: Promise<unknown>) => Promise<boolean>
  notify: (notice: Notice | null) => void
  close: () => void
}

const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`

/** Telas do aplicativo, guardadas enquanto a pessoa navega. */
export function MapPanel({ map, folder, connected, act, notify, close }: Props) {
  const { screens, running, outside } = map
  const [open, setOpen] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const status = !connected
    ? 'Esperando o celular voltar'
    : outside
      ? 'Você está fora do aplicativo. Nada é guardado.'
      : 'Mapeando. Espere cada tela aparecer na lista antes de sair dela.'
  const save = () =>
    act(
      sentinel.androidSaveMap().then((path) => {
        if (path) notify({ kind: 'ok', text: running ? 'Mapa salvo. Cada tela nova entra na pasta sozinha.' : 'Mapa salvo.' })
      }),
    )
  const addNow = async () => {
    setAdding(true)
    await act(sentinel.androidMapNow())
    setAdding(false)
  }
  return (
    <aside className="report scroll" aria-label="Mapa das telas">
      <header className="row">
        <h2>Mapa das telas</h2>
        {!running && (
          <button className="icon" aria-label="Fechar o mapa" onClick={close}>
            <X size={16} />
          </button>
        )}
      </header>
      {running && (
        <p className="row title" role="status">
          <i className={`dot ${outside || !connected ? '' : 'critica running'}`} aria-hidden /> <span>{status}</span>
        </p>
      )}
      <div className="row wrap">
        {running && (
          <button className="primary" onClick={() => void act(sentinel.androidStopMap())}>
            <Square size={14} aria-hidden /> Terminar
          </button>
        )}
        {!folder && (
          <button className={running ? undefined : 'primary'} disabled={!screens.length} onClick={() => void save()}>
            <FolderDown size={15} aria-hidden /> Salvar em uma pasta
          </button>
        )}
        {running && (
          <button className="link" disabled={!connected || outside || adding} onClick={() => void addNow()}>
            <Plus size={14} aria-hidden /> Guardar a tela de agora
          </button>
        )}
      </div>
      {folder ? (
        <p className="hint folder-path">
          {running ? 'Salvando em' : 'Salvo em'} {folder}
        </p>
      ) : (
        <p className="hint">
          A pasta recebe as imagens, um resumo em Markdown, uma planilha, um JSON e os localizadores em Python para o Appium.
        </p>
      )}
      <p className="hint">As imagens podem mostrar dados pessoais. O que você digita nos campos não entra na lista de elementos.</p>
      {screens.length > 0 && <h3>{count(screens.length, 'tela', 'telas')}</h3>}
      <ol className="mapped">
        {screens.toReversed().map((screen) => (
          <ScreenRow
            key={screen.id}
            screen={screen}
            open={open === screen.id}
            toggle={() => setOpen(open === screen.id ? null : screen.id)}
            act={act}
            notify={notify}
          />
        ))}
      </ol>
      {running && !screens.length && <p className="hint">Nenhuma tela ainda.</p>}
    </aside>
  )
}

interface RowProps extends Pick<Props, 'act' | 'notify'> {
  screen: MappedScreen
  open: boolean
  toggle: () => void
}

function ScreenRow({ screen, open, toggle, act, notify }: RowProps) {
  const { id, name, activity, elements } = screen
  const [image, setImage] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  useUnsaved('o novo nome', editing !== null && editing !== name)
  useEffect(() => void sentinel.androidScreenImage(id).then(setImage, () => {}), [id])
  const fragile = elements.filter((element) => element.fragile).length
  const remove = async () => {
    if (await confirmAction({ title: `Remover a tela "${name}"?`, text: 'Ela sai do mapa e da pasta salva.', action: 'Remover' }))
      await act(sentinel.androidRemoveScreen(id))
  }
  return (
    <li>
      <button className="mapped-head" aria-expanded={open} onClick={toggle}>
        <span className="thumb">{image && <img src={image} alt="" />}</span>
        <span className="what">
          <span className="title">{name}</span>
          <small>
            {count(elements.length, 'elemento', 'elementos')}
            {fragile > 0 && `, ${count(fragile, 'frágil', 'frágeis')}`}
          </small>
        </span>
      </button>
      {open && (
        <div className="mapped-body">
          {editing === null ? (
            <div className="row wrap">
              <button className="link" onClick={() => setEditing(name)}>
                <Pencil size={13} aria-hidden /> Renomear
              </button>
              <button className="link" onClick={() => void remove()}>
                <Trash2 size={13} aria-hidden /> Remover
              </button>
            </div>
          ) : (
            <form
              className="row"
              onSubmit={(event) => {
                event.preventDefault()
                void act(sentinel.androidRenameScreen(id, editing)).then((ok) => ok && setEditing(null))
              }}
            >
              <input
                autoFocus
                aria-label="Nome da tela"
                value={editing}
                maxLength={80}
                onChange={({ target }) => setEditing(target.value)}
              />
              <button className="icon" aria-label="Salvar o nome" disabled={!editing.trim()}>
                <Check size={16} />
              </button>
            </form>
          )}
          <small className="hint folder-path">{activity}</small>
          <ul>
            {elements.map((element) => (
              <ElementRow key={element.name} element={element} notify={notify} />
            ))}
          </ul>
        </div>
      )}
    </li>
  )
}

function ElementRow({ element, notify }: { element: MappedElement } & Pick<Props, 'notify'>) {
  const { label, kind, name, xpath, best, fragile } = element
  const copy = (value: string, what: string) =>
    void sentinel.copyText(value).then(
      () => notify({ kind: 'ok', text: `${what} de "${label || name}": copiado.` }),
      (error) => notify({ kind: 'erro', text: messageOf(error) }),
    )
  return (
    <li>
      <span>
        {label || name} <small>{kind}</small>
      </span>
      {best !== 'xpath' && (
        <div className="row">
          <code>{locatorOf(element)}</code>
          <button
            className="icon"
            aria-label={`Copiar ${best === 'id' ? 'o identificador' : 'a descrição'} de ${label || name}`}
            onClick={() => copy(locatorOf(element), best === 'id' ? 'Identificador' : 'Descrição')}
          >
            <Copy size={13} />
          </button>
        </div>
      )}
      <div className="row">
        <code>{xpath}</code>
        <button className="icon" aria-label={`Copiar o XPath de ${label || name}`} onClick={() => copy(xpath, 'XPath')}>
          <Copy size={13} />
        </button>
      </div>
      {fragile && <small className="warning-text">Frágil: depende da posição na tela</small>}
    </li>
  )
}
