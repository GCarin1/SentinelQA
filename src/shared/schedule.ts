export interface Schedule {
  enabled: boolean
  /** HH:MM no horário do computador. */
  time: string
  /** 0 é domingo. */
  days: number[]
  /** Vazio executa todos os testes. */
  feature: string
}

export const DEFAULT_SCHEDULE: Schedule = { enabled: false, time: '08:00', days: [1, 2, 3, 4, 5], feature: '' }

/** Próximo horário depois de `after`, ou null quando nada está agendado. */
export function nextRun({ enabled, time, days }: Schedule, after: Date): Date | null {
  const [, hour, minute] = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time) ?? []
  if (!enabled || hour === undefined) return null
  for (let ahead = 0; ahead <= 7; ahead++) {
    const date = new Date(after.getFullYear(), after.getMonth(), after.getDate() + ahead, Number(hour), Number(minute))
    if (date > after && days.includes(date.getDay())) return date
  }
  return null
}

/** Testes simultâneos em navegadores externos. Cada um consome algumas centenas de MB de memória. */
export const MAX_PARALLEL = 6

/** Andamento de uma execução em grupo. */
export interface BatchProgress {
  total: number
  done: number
  failed: number
}

/** Resultado de uma execução em grupo. */
export interface BatchResult {
  passed: number
  /** Nome dos testes que falharam. */
  failed: string[]
  /** Os mesmos testes, para achá-los na lista. */
  failedIds?: number[]
  /** Testes que passaram só na repetição. Também contam em `passed`. */
  retriedIds?: number[]
  /** Testes que nem começaram, como os que usam um dado sem valor. */
  blocked?: { name: string; reason: string }[]
  /** Testes de aplicativo que não rodaram por falta do celular. */
  skipped?: { count: number; reason: string }
}

export function describeBatch({ passed, failed, skipped, blocked = [], retriedIds = [] }: BatchResult): string {
  const total = passed + failed.length
  const [first] = blocked
  if (first) {
    const left = `${blocked.length === 1 ? '1 não começou' : `${blocked.length} não começaram`}: ${first.name}. ${first.reason}`
    return total || skipped ? `${describeBatch({ passed, failed, retriedIds, ...(skipped && { skipped }) })} ${left}` : left
  }
  if (skipped) {
    const left = `${skipped.reason} ${skipped.count === 1 ? '1 teste de aplicativo não foi executado' : `${skipped.count} testes de aplicativo não foram executados`}.`
    return total ? `${describeBatch({ passed, failed, retriedIds })} ${left}` : left
  }
  if (total === 0) return 'Nenhum teste para executar.'
  const again = retriedIds.length
  if (failed.length === 0) return total === 1 ? `O teste passou${again ? ', só na repetição' : ''}.` : `Os ${total} testes passaram${again ? `, ${again} só na repetição` : ''}.`
  const names = failed.slice(0, 3).join('; ') + (failed.length > 3 ? ` e mais ${failed.length - 3}` : '')
  return `${failed.length} de ${total} ${failed.length === 1 ? 'falhou' : 'falharam'}: ${names}.${again ? ` ${again} ${again === 1 ? 'passou' : 'passaram'} só na repetição.` : ''}`
}
