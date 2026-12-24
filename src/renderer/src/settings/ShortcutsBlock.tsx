import { RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { assignKeys, conflictsOf, FIXED, keysOf, keysProblem, PLACES, SHORTCUTS, showKeys, type KeyMap, type ShortcutId } from '../../../shared/shortcuts'
import { isMac } from '../bridge'
import { useShortcuts } from '../shortcuts'
import { confirmAction } from '../ui/Dialog'
import type { BlockProps, SearchItem } from './common'

const idOf = (id: ShortcutId) => `atalho-${id}`
const labelOf = (id: ShortcutId) => SHORTCUTS.find((item) => item.id === id)!.label
const say = (keys: string) => showKeys(keys, isMac)

/** Teclas de cada ação. */
export const shortcutsItems: SearchItem[] = SHORTCUTS.map(({ id, label }) => ({ id: idOf(id), label, words: 'atalho tecla teclado' }))

/** Espera as teclas novas de uma ação. Os outros atalhos não valem enquanto isso, menos a saída do tema. */
function KeyCapture({ id, start, map, use, cancel }: { id: ShortcutId; start: string | null; map: KeyMap; use: (keys: string) => void; cancel: () => void }) {
  /** Vazio deixa a ação sem tecla. Null ainda espera. */
  const [keys, setKeys] = useState(start)
  const [problem, setProblem] = useState('')
  const taken = keys ? conflictsOf(id, keys, map) : []
  const shown = keys === null ? '' : keys ? say(keys) : 'Sem tecla'
  const press = (event: KeyboardEvent<HTMLInputElement>) => {
    const { nativeEvent } = event
    if ((event.ctrlKey || event.metaKey) && event.altKey && event.code === 'Digit0') return cancel()
    event.preventDefault()
    event.stopPropagation()
    if (event.repeat) return
    const next = keysOf(nativeEvent)
    if (next === 'Escape' || next === 'Tab' || next === 'Shift+Tab') return cancel()
    if (next === 'Enter' && keys !== null) return use(keys)
    if (next === 'Delete') {
      setProblem('')
      return setKeys('')
    }
    if (!next) {
      // Só Ctrl, Alt ou Shift: falta a outra tecla.
      if (['Control', 'Alt', 'AltGraph', 'Shift', 'Meta'].includes(event.key)) return
      setKeys(null)
      return setProblem('Esta tecla não serve para um atalho. Escolha outra.')
    }
    const wrong = keysProblem(next, isMac)
    setProblem(wrong ?? '')
    setKeys(wrong ? null : next)
  }
  const conflict = taken.length > 0 && `${shown} já é de ${taken.map(labelOf).join(' e ')}, que ${taken.length > 1 ? 'ficariam' : 'ficaria'} sem tecla.`
  return (
    <>
      <input
        className="capture"
        autoFocus
        readOnly
        aria-label={`Teclas novas para ${labelOf(id)}`}
        aria-invalid={problem ? true : undefined}
        aria-describedby="atalho-resposta"
        placeholder="Pressione as teclas"
        value={shown}
        onKeyDown={press}
      />
      {keys !== null && (
        <button className="primary" onClick={() => use(keys)}>
          {conflict ? 'Usar aqui' : 'Salvar'}
        </button>
      )}
      <button onClick={cancel}>Cancelar</button>
      <p id="atalho-resposta" role="status" className={problem ? 'error-text' : conflict ? 'warning-text' : 'hint'}>
        {problem ||
          (conflict
            ? `${conflict} Enter usa aqui, Esc cancela.`
            : keys !== null
              ? `${shown}. Enter salva, Esc cancela.`
              : 'Esc cancela. Delete deixa a ação sem tecla.')}
      </p>
    </>
  )
}

export function ShortcutsBlock({ settings, save }: BlockProps) {
  const map = useShortcuts()
  const [editing, setEditing] = useState<{ id: ShortcutId; start: string | null } | null>(null)
  /** Ação que recebe o foco de volta quando a troca termina. */
  const back = useRef<ShortcutId | null>(null)
  useEffect(() => {
    if (!editing && back.current) document.getElementById(idOf(back.current))?.focus()
    back.current = null
  }, [editing])
  const finish = (id: ShortcutId) => {
    back.current = id
    setEditing(null)
  }
  const store = (id: ShortcutId, keys: string) => void save({ shortcuts: assignKeys(settings.shortcuts, id, keys) as Record<string, string> }).then(() => finish(id))
  const changed = SHORTCUTS.filter(({ id, keys }) => map[id] !== keys)
  const restore = (id: ShortcutId, usual: string) => {
    // A tecla de fábrica pode estar com outra ação: quem decide é a pessoa.
    if (conflictsOf(id, usual, map).length) return setEditing({ id, start: usual })
    store(id, usual)
    document.getElementById(idOf(id))?.focus()
  }
  const restoreAll = async () => {
    const yes = await confirmAction({
      title: 'Voltar todos os atalhos ao padrão?',
      text: changed.length === 1 ? '1 atalho trocado será perdido.' : `${changed.length} atalhos trocados serão perdidos.`,
      action: 'Voltar ao padrão',
    })
    if (yes) await save({ shortcuts: {} })
  }
  return (
    <>
      <p className="hint">Com o foco no site testado, as teclas vão para ele. Só {say('F1')}, que mostra os atalhos, continua valendo.</p>
      {PLACES.map(({ id: place, label: title }) => {
        const rows = SHORTCUTS.filter((item) => item.place === place)
        if (!rows.length) return null
        return (
          <div key={place} className="shortcut-group">
            <h3>{title}</h3>
            <ul className="shortcuts" aria-label={title}>
              {rows.map(({ id, label, keys: usual }) => (
                <li
                  key={id}
                  onBlur={({ currentTarget, relatedTarget }) => {
                    if (editing?.id === id && relatedTarget && !currentTarget.contains(relatedTarget)) setEditing(null)
                  }}
                >
                  <span>{label}</span>
                  {editing?.id === id ? (
                    <KeyCapture id={id} start={editing.start} map={map} use={(keys) => store(id, keys)} cancel={() => finish(id)} />
                  ) : (
                    <>
                      {map[id] ? <kbd>{say(map[id])}</kbd> : <small>Sem tecla</small>}
                      {map[id] !== usual && (
                        <button className="icon" aria-label={`Voltar ${label} ao padrão`} title={`Voltar ao padrão (${say(usual)})`} onClick={() => restore(id, usual)}>
                          <RotateCcw size={15} aria-hidden />
                        </button>
                      )}
                      <button id={idOf(id)} aria-label={`Trocar a tecla de ${label}`} onClick={() => setEditing({ id, start: null })}>
                        Trocar
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )
      })}
      <div className="shortcut-group">
        <h3>Fixos</h3>
        <ul className="shortcuts" aria-label="Fixos">
          {FIXED.filter((item) => !('panel' in item)).map(({ id, label, keys }) => (
            <li key={id}>
              <span>{label}</span>
              <kbd>{say(keys)}</kbd>
            </li>
          ))}
        </ul>
        <p className="hint">Estas teclas não mudam. {say('Mod+Alt+0')} é a saída quando um tema deixa a tela ilegível.</p>
      </div>
      <button aria-disabled={!changed.length || undefined} onClick={() => changed.length > 0 && void restoreAll()}>
        Voltar todos ao padrão
      </button>
    </>
  )
}
