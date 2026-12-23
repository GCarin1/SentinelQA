import { Bug, Copy, CornerLeftUp, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { AppElement, AppScreen } from '../../shared/android'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'

interface Props {
  element: AppElement
  screen: AppScreen
  select: (element: AppElement) => void
  close: () => void
  /** Null enquanto um relato é preparado. */
  report: (() => void) | null
  notify: (notice: Notice | null) => void
}

const FOUND = { id: 'único nesta tela pelo identificador', descricao: 'único nesta tela pela descrição', xpath: 'localizado pelo XPath' }

export function ElementPanel({ element, screen, select, close, report, notify }: Props) {
  const { kind, label, resourceId, description, text, className, xpath, box, best, fragile, password } = element
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])
  const outer = screen.elements.find(({ id }) => id === element.parent)
  const facts: [label: string, value: string, code?: boolean, missing?: string][] = [
    ['Identificador', resourceId, true, 'Sem identificador'],
    ['Descrição', description, false, 'Sem descrição de acessibilidade'],
    ['Texto', text, false, password ? 'Campo de senha' : kind === 'Campo' ? 'O que foi digitado não é mostrado' : 'Sem texto'],
    ['Classe', className, true],
    ['XPath', xpath, true],
    ['Posição', `x ${box.x}, y ${box.y}`],
    ['Tamanho', `${box.width} x ${box.height} px`],
  ]
  const copy = (value: string, done: string) =>
    void sentinel.copyText(value).then(
      () => notify({ kind: 'ok', text: done }),
      (error) => notify({ kind: 'erro', text: messageOf(error) }),
    )
  return (
    <aside className="report scroll" aria-label="Elemento">
      <header className="row">
        <h2 ref={title} tabIndex={-1}>
          Elemento
        </h2>
        <button className="icon" aria-label="Fechar o elemento" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <div>
        <strong>{label || kind}</strong>
        <p className="hint">
          {kind}, {fragile ? 'sem nada que o identifique' : FOUND[best]}
        </p>
      </div>
      {fragile && (
        <p className="warning-text">
          O XPath depende da posição do elemento e pode quebrar quando a tela mudar. Peça ao time um identificador ou uma descrição de
          acessibilidade.
        </p>
      )}
      <dl className="measures copyable">
        {facts.map(([name, value, code, missing]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd className={value && code ? 'code' : undefined}>{value || <span className="hint">{missing}</span>}</dd>
            {value && (
              <dd>
                <button
                  className="icon"
                  aria-label={`Copiar ${name.toLowerCase()}`}
                  title={`Copiar ${name.toLowerCase()}`}
                  onClick={() => copy(value, `${name}: copiado.`)}
                >
                  <Copy size={14} />
                </button>
              </dd>
            )}
          </div>
        ))}
      </dl>
      <div className="row wrap">
        <button className="primary" disabled={!report} onClick={() => report?.()}>
          <Bug size={14} aria-hidden /> Relatar bug
        </button>
        <button
          onClick={() =>
            copy(
              facts
                .filter(([, value]) => value)
                .map(([name, value]) => `${name}: ${value}`)
                .join('\n'),
              'Dados do elemento copiados.',
            )
          }
        >
          <Copy size={14} aria-hidden /> Copiar tudo
        </button>
        {outer && (
          <button className="link" onClick={() => select(outer)}>
            <CornerLeftUp size={14} aria-hidden /> Elemento de fora
          </button>
        )}
      </div>
    </aside>
  )
}
