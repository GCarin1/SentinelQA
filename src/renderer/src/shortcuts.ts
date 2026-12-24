import { createContext, useContext, useEffect, useRef } from 'react'
import { ariaKeys, FIXED_KEYS, shortcutKeys, showKeys, type FixedId, type KeyMap, type ShortcutId } from '../../shared/shortcuts'
import { isMac } from './bridge'

/** A tecla de cada ação, com as trocas da pessoa. */
export const Shortcuts = createContext<KeyMap>(shortcutKeys({}))
export const useShortcuts = (): KeyMap => useContext(Shortcuts)

/** Ouve o teclado enquanto estiver na tela, sempre com o que foi desenhado por último. */
export function useKeydown(press: (event: KeyboardEvent) => void): void {
  const latest = useRef(press)
  latest.current = press
  useEffect(() => {
    const listen = (event: KeyboardEvent) => latest.current(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])
}

export const tipOf = (map: KeyMap, text: string, id: ShortcutId | FixedId): { title: string; 'aria-keyshortcuts'?: string } => {
  const keys = { ...map, ...FIXED_KEYS }[id]
  return keys ? { title: `${text} (${showKeys(keys, isMac)})`, 'aria-keyshortcuts': ariaKeys(keys, isMac) } : { title: text }
}
/** Dica do botão com a tecla dele, como "Fechar (Esc)". */
export function useTip(): (text: string, id: ShortcutId | FixedId) => ReturnType<typeof tipOf> {
  const map = useShortcuts()
  return (text, id) => tipOf(map, text, id)
}
