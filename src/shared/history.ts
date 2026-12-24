import type { BrowserId } from './browsers'

/** Duração para ler, com vírgula. */
export const seconds = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`

/** Quantas execuções de cada teste aparecem no histórico. */
export const HISTORY_SIZE = 10

export interface PastRun {
  startedAt: string
  durationMs: number
  ok: boolean
  message: string | null
  browser: BrowserId | null
  device?: string
  /** Vazio quando o teste usou os endereços gravados. */
  environment: string
}

/**
 * Vezes em que o resultado mudou de uma execução para a seguinte, nas mesmas condições.
 * Falhar só em um navegador ou ambiente é diferença entre eles, não instabilidade.
 */
export function resultChanges(runs: PastRun[]): number {
  const last = new Map<string, boolean>()
  let changes = 0
  for (const { browser, device, environment, ok } of runs) {
    const key = JSON.stringify([browser ?? device, environment])
    const before = last.get(key)
    if (before !== undefined && before !== ok) changes++
    last.set(key, ok)
  }
  return changes
}

/** Uma mudança só pode ser um defeito que surgiu ou foi corrigido. Duas ou mais indicam um teste instável. */
export const isUnstable = (runs: PastRun[]): boolean => resultChanges(runs) >= 2
