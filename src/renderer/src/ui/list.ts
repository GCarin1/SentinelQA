import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { rangeOf } from '../../../shared/bug-list'

/** Marcação de itens. O que sai da lista sai da seleção: nada que a pessoa não vê é alterado. */
export function useSelection(ids: number[]) {
  const [marked, setMarked] = useState<number[]>([])
  const last = useRef<number | null>(null)
  const chosen = ids.filter((id) => marked.includes(id))
  return {
    chosen,
    clear: () => setMarked([]),
    all: () => setMarked(ids),
    /** Com Shift, vale para todos os itens desde o último clicado. */
    toggle: (id: number, { shiftKey }: Pick<MouseEvent, 'shiftKey'>) => {
      const on = !chosen.includes(id)
      const range = shiftKey ? rangeOf(ids, last.current, id) : [id]
      last.current = id
      setMarked(on ? [...new Set([...chosen, ...range])] : chosen.filter((item) => !range.includes(item)))
    },
    toggleAll: (group: number[]) =>
      setMarked(group.every((id) => chosen.includes(id)) ? chosen.filter((id) => !group.includes(id)) : [...new Set([...chosen, ...group])]),
  }
}

const row = (id: number) => document.querySelector<HTMLElement>(`[data-row="${id}"]`)

interface Keys {
  /** Na ordem da tela, sem os de grupos fechados. */
  ids: number[]
  opened: number | null
  open: (id: number) => Promise<void> | void
  /** Devolve false se a pessoa decidiu continuar no detalhe. */
  close: () => Promise<boolean>
  selectAll: () => void
}

/** Esc fecha o detalhe, Alt com as setas troca de item e Ctrl+A (Cmd+A no Mac) marca todos. Devolve o que o botão Fechar faz. */
export function useListKeys(keys: Keys): () => Promise<void> {
  const latest = useRef(keys)
  latest.current = keys
  const close = async () => {
    const { opened } = latest.current
    if (opened === null || !(await latest.current.close())) return
    requestAnimationFrame(() => row(opened)?.focus())
  }
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const { ids, opened, open, selectAll } = latest.current
      const target = event.target as HTMLElement
      const writing = target.matches?.('input:not([type=checkbox]), textarea, select, [contenteditable]')
      if (event.defaultPrevented || document.querySelector('dialog[open], :popover-open')) return
      if (event.key === 'Escape' && !writing) void close()
      else if (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp') && ids.length) {
        event.preventDefault()
        // Sem detalhe aberto, parte da linha com o foco.
        const at = ids.indexOf(opened ?? Number(target.dataset?.['row'] ?? -1))
        const next = ids[event.key === 'ArrowDown' ? at + 1 : Math.max(at, 1) - 1]
        if (next !== undefined && next !== opened) void Promise.resolve(open(next)).then(() => requestAnimationFrame(() => row(next)?.focus()))
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a' && !writing) {
        event.preventDefault()
        selectAll()
      }
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
  // A lista estreita ao abrir o detalhe, e a linha escolhida continua à vista.
  useEffect(() => {
    if (keys.opened !== null) row(keys.opened)?.scrollIntoView({ block: 'nearest' })
  }, [keys.opened])
  return close
}
