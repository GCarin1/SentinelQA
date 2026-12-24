import { useRef, useState } from 'react'
import { FIXED, FIXED_KEYS, keysOf, PLACES, SHORTCUTS, showKeys, type Place } from '../../shared/shortcuts'
import { isMac } from './bridge'
import { useKeydown, useShortcuts } from './shortcuts'
import { Modal } from './ui/Dialog'

/** Só leitura: mostra as teclas que valem agora, com o lugar em que a pessoa está em primeiro. */
export function ShortcutsPanel({ first, close, change }: { first: Place; close: () => void; change: () => void }) {
  const map = useShortcuts()
  const body = useRef<HTMLDivElement>(null)
  // Trocar as teclas sai da página, e um editor aberto por baixo perderia as marcas.
  const [alone] = useState(() => !document.querySelector('dialog[open]'))
  // Fechar pelo diálogo devolve o foco para onde ele estava.
  const leave = () => body.current?.closest('dialog')?.close()
  useKeydown((event) => {
    if (keysOf(event) !== FIXED_KEYS.ajuda || event.repeat) return
    event.preventDefault()
    leave()
  })
  const places = [...PLACES].sort((a, b) => Number(b.id === first) - Number(a.id === first))
  return (
    <Modal title="Atalhos de teclado" wide close={close}>
      <div className="shortcuts-panel" ref={body}>
        {/* Recebe o foco para as setas rolarem a lista. */}
        <div className="all-places scroll" tabIndex={0} role="group" aria-label="Teclas de cada lugar">
          <div>
            {places.map(({ id, label }) => {
              const rows = [...FIXED, ...SHORTCUTS.map((item) => ({ ...item, keys: map[item.id] }))].filter(({ place, keys }) => place === id && keys)
              return (
                <section key={id}>
                  <h3>{label}</h3>
                  <dl>
                    {rows.map((item) => (
                      <div key={item.id}>
                        <dt>{item.label}</dt>
                        <dd>
                          <kbd>{showKeys(item.keys, isMac)}</kbd>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )
            })}
          </div>
        </div>
        <div className="row end">
          {alone && <button onClick={change}>Trocar teclas</button>}
          <button onClick={leave}>Fechar</button>
        </div>
      </div>
    </Modal>
  )
}
