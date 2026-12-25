import type { MeasuredTime } from './page-time'
import type { BrowserId } from './browsers'
import type { NetworkCondition } from './preferences'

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
  /** Ausente é a internet normal. */
  network?: NetworkCondition
  /** Quantas vezes o teste rodou até este resultado. Ausente é uma. */
  attempts?: number
  /** Tempos de página que o teste mediu. */
  times?: MeasuredTime[]
}

/** Falhou e passou em seguida, sem nada mudar: é a prova mais direta de um teste instável. */
export const passedOnRetry = ({ ok, attempts = 1 }: { ok: boolean; attempts?: number }): boolean => ok && attempts > 1

/** Frase do resultado de um teste que precisou repetir, ou vazio. */
export const attemptsText = ({ ok, attempts = 1 }: { ok: boolean; attempts?: number }): string =>
  attempts < 2 ? '' : ok ? `Passou na ${attempts}ª tentativa` : `Falhou nas ${attempts} tentativas`

/**
 * Vezes em que o resultado mudou de uma execução para a seguinte, nas mesmas condições.
 * Falhar só em um navegador, ambiente ou condição de rede é diferença entre eles, não instabilidade.
 */
export function resultChanges(runs: PastRun[]): number {
  const last = new Map<string, boolean>()
  let changes = 0
  for (const { browser, device, environment, network = '', ok } of runs) {
    const key = JSON.stringify([browser ?? device, environment, network])
    const before = last.get(key)
    if (before !== undefined && before !== ok) changes++
    last.set(key, ok)
  }
  return changes
}

/** Uma mudança só pode ser um defeito que surgiu ou foi corrigido. Duas ou mais, ou passar só na repetição, indicam um teste instável. */
export const isUnstable = (runs: PastRun[]): boolean => runs.some(passedOnRetry) || resultChanges(runs) >= 2
