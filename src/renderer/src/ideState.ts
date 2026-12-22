import { useSyncExternalStore } from 'react'
import { NO_IDE, type IdeState } from '../../shared/ide'
import { sentinel } from './bridge'

/** Guardado fora das telas: a que abre depois já encontra o estado atual. */
let current = NO_IDE
const listeners = new Set<() => void>()
sentinel.on('ide', (state) => {
  current = state
  listeners.forEach((listener) => listener())
})

export const useIde = (): IdeState =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    () => current,
  )
