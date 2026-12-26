import { Layers, MousePointerClick, Pencil, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SEVERITY_LABEL, type CollectedBug, type CollectionMode } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel, useOnce } from './bridge'

interface Props {
  items: CollectedBug[]
  collecting: boolean
  /** Não há página aberta para marcar. */
  blocked: boolean
  collect: (on: boolean) => void
  /** Abre o item para escrever. */
  edit: (id: string) => void
  close: () => void
  notify: (notice: Notice) => void
}

/** Relatos marcados um atrás do outro, até virarem vários bugs ou um só. */
export function BugCollection({ items, collecting, blocked, collect, edit, close, notify }: Props) {
  const once = useOnce()
  const [error, setError] = useState('')
  const [dropping, setDropping] = useState(false)
  const last = useRef<HTMLLIElement>(null)
  const count = useRef(items.length)
  useEffect(() => {
    if (items.length > count.current) last.current?.scrollIntoView({ block: 'nearest' })
    count.current = items.length
    setError('')
  }, [items])
  const act = (work: () => Promise<unknown>) => once(() => work().catch((cause) => setError(messageOf(cause))))
  const create = (mode: CollectionMode) =>
    act(async () => {
      const bugs = await sentinel.createCollected(mode)
      close()
      notify({ kind: 'ok', text: bugs.length === 1 ? `Bug ${bugs[0]!.id} salvo${items.length > 1 ? `, com ${items.length} itens` : ''}.` : `${bugs.length} bugs salvos.` })
    })
  const several = items.length > 1

  return (
    <aside className="report scroll collection" aria-label="Lista de bugs">
      <header className="row">
        <h2>Lista de bugs</h2>
        <button className="icon" aria-label="Fechar a lista" title="Os itens continuam guardados" onClick={close}>
          <X size={16} />
        </button>
      </header>
      {collecting ? (
        <div className="note collecting" role="status">
          <MousePointerClick size={16} aria-hidden />
          <p>Clique em cada elemento com defeito. O site não recebe os cliques.</p>
          <button onClick={() => collect(false)}>Parar</button>
        </div>
      ) : (
        <button disabled={blocked} title={blocked ? 'Abra o sistema no Navegador para marcar' : undefined} onClick={() => collect(true)}>
          <MousePointerClick size={14} aria-hidden /> {items.length ? 'Marcar mais' : 'Marcar elementos'}
        </button>
      )}
      {items.length === 0 && !collecting && <p className="hint">Nada na lista ainda.</p>}
      <ol className="collected">
        {items.map((item, index) => (
          <li key={item.id} ref={index === items.length - 1 ? last : undefined}>
            <button className="collected-item" aria-label={`Editar o item ${index + 1}: ${item.title}`} onClick={() => edit(item.id)}>
              <span className="thumb">{item.thumb && <img src={item.thumb} alt="" />}</span>
              <span>
                <strong>{item.title || 'Sem título'}</strong>
                <small>
                  {SEVERITY_LABEL[item.severity]}, {item.place}
                </small>
                {item.problem && (
                  <small className="warning-text">
                    <Pencil size={12} aria-hidden /> {item.problem}
                  </small>
                )}
              </span>
            </button>
            <button className="icon" aria-label={`Tirar da lista o item ${index + 1}: ${item.title}`} title="Tirar da lista" onClick={() => act(() => sentinel.dropCollected(item.id))}>
              <X size={14} />
            </button>
          </li>
        ))}
      </ol>
      {items.length > 0 && (
        <div className="submit work-end" role="group" aria-label="Criar bugs">
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          {dropping ? (
            <>
              <p role="alert">{several ? `Os ${items.length} itens e as capturas deles serão apagados.` : 'O item e as capturas dele serão apagados.'}</p>
              <div className="row wrap">
                <button className="danger" onClick={() => act(() => sentinel.dropCollected(null).then(() => setDropping(false)))}>
                  Descartar tudo
                </button>
                <button autoFocus onClick={() => setDropping(false)}>
                  Continuar
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="row wrap">
                <button className="primary" onClick={() => create('separados')}>
                  {several ? `Criar ${items.length} bugs` : 'Criar bug'}
                </button>
                {several && (
                  <button title={`O bug fica com o título do primeiro item: ${items[0]!.title}`} onClick={() => create('juntos')}>
                    <Layers size={14} aria-hidden /> Criar um bug só
                  </button>
                )}
                <button className="link" onClick={() => setDropping(true)}>
                  Descartar
                </button>
              </div>
              {several && <small className="hint">Em um bug só, o primeiro item dá o título e a severidade.</small>}
            </>
          )}
        </div>
      )}
    </aside>
  )
}
