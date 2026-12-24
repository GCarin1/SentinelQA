import { useEffect, useRef, useState } from 'react'
import type { Bridge, Events } from '../../shared/types'

declare global {
  interface Window {
    sentinel: Bridge
  }
}

export const sentinel = window.sentinel
export const isMac = navigator.platform.startsWith('Mac')

export function useEvent<K extends keyof Events>(event: K, initial: Events[K]): Events[K]
export function useEvent<K extends keyof Events>(event: K): Events[K] | null
export function useEvent<K extends keyof Events>(event: K, initial: Events[K] | null = null) {
  const [value, setValue] = useState(initial)
  useEffect(() => sentinel.on(event, setValue as (payload: Events[K]) => void), [event])
  return value
}

/** O estado de agora, para quem precisa dele já na primeira vez em que aparece. */
export function latestOf<K extends keyof Events>(event: K): Events[K] | null {
  let found: Events[K] | null = null
  sentinel.on(event, (payload) => void (found = payload))()
  return found
}

/** Ignora um pedido enquanto o anterior não termina: um clique duplo não faz a ação duas vezes. */
export function useOnce(): (work: () => Promise<unknown>) => void {
  const running = useRef(false)
  return (work) => {
    if (running.current) return
    running.current = true
    void work().finally(() => (running.current = false))
  }
}

/** O Electron prefixa os erros do processo principal com detalhes que não ajudam o usuário. */
export function messageOf(error: unknown): string {
  return String(error instanceof Error ? error.message : error).replace(
    /^Error invoking remote method '[^']+': (?:\w*Error: )?/,
    '',
  )
}
