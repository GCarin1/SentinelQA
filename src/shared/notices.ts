import { maskText } from './mask'
import type { NoticeSettings } from './preferences'
import { describeBatch, type BatchResult } from './schedule'
import { isNear, isOver, monthName, percentOf, usd, type SpendGauge } from './spending'
import type { AgentState } from './types'

export interface NoticeText {
  title: string
  body: string
}

/** Aonde o clique no aviso leva. */
export type NoticePlace =
  | { to: 'testes'; result: BatchResult | null; error?: string }
  /** Sem número, mostra todos lado a lado. */
  | { to: 'agente'; agent: number | null }
  | { to: 'gastos' }
export interface NoticeTarget {
  place: NoticePlace
  /** Projeto que estava aberto quando o aviso saiu. */
  project: { id: string; name: string } | null
}

export const wantsBatch = (mode: NoticeSettings['batch'], result: Pick<BatchResult, 'failed' | 'blocked' | 'skipped'>): boolean =>
  mode === 'sempre' || (mode === 'falha' && result.failed.length + pending(result) > 0)

const pending = ({ blocked = [], skipped }: Pick<BatchResult, 'blocked' | 'skipped'>): number => blocked.length + (skipped?.count ?? 0)
const notStarted = (count: number) => (count === 1 ? '1 não começou' : `${count} não começaram`)

/** O aviso fica à vista na tela bloqueada: os nomes passam pelo mascaramento. */
export function batchNotice(result: BatchResult): NoticeText {
  const { passed, failed } = result
  const left = pending(result)
  if (failed.length) {
    const names = failed.slice(0, 3).map(maskText).join('; ') + (failed.length > 3 ? ` e mais ${failed.length - 3}` : '')
    return {
      title: failed.length === 1 ? '1 teste falhou' : `${failed.length} testes falharam`,
      body: `${names}. De ${passed + failed.length} ${passed + failed.length === 1 ? 'teste' : 'testes'}.${left ? ` ${notStarted(left)}.` : ''}`,
    }
  }
  if (left) return { title: 'Testes concluídos com pendências', body: `${passed ? `${passed === 1 ? '1 passou' : `${passed} passaram`} e ` : ''}${notStarted(left)}.` }
  return { title: 'Testes concluídos', body: describeBatch(result) }
}

export const scheduledNotice = (result: BatchResult): NoticeText => ({ title: 'Execução agendada', body: maskText(describeBatch(result)) })
export const SCHEDULE_BROKEN: NoticeText = { title: 'Execução agendada não terminou', body: 'Abra para ver o motivo.' }

/** O que a IA escreveu não entra: pode citar dados do site. */
export const waitingNotice = ({ paused }: Pick<AgentState, 'paused'>): NoticeText =>
  paused
    ? { title: 'O agente parou no limite de gasto', body: 'Abra para continuar ou encerrar.' }
    : { title: 'O agente espera você', body: 'Abra o SentinelQA para responder.' }

export function endedNotice(agents: Pick<AgentState, 'testIds' | 'bugs'>[]): NoticeText {
  const tests = agents.reduce((sum, { testIds }) => sum + testIds.length, 0)
  const bugs = agents.reduce((sum, agent) => sum + agent.bugs, 0)
  const done = [
    ...(tests ? [tests === 1 ? '1 teste salvo' : `${tests} testes salvos`] : []),
    ...(bugs ? [bugs === 1 ? '1 bug relatado' : `${bugs} bugs relatados`] : []),
  ]
  return {
    title: agents.length === 1 ? 'O agente terminou' : `${agents.length} agentes terminaram`,
    body: done.length ? `${done.join(' e ')}.` : 'Nenhum teste salvo.',
  }
}

/** Só quando o gasto passa dos 80% nesta soma. Quem chega ao limite recebe o aviso do agente parado. */
export function spendNotice(before: number, gauge: Pick<SpendGauge, 'spent' | 'limit'>, now = new Date()): NoticeText | null {
  const old = { spent: before, limit: gauge.limit }
  if (!isNear(gauge) || isNear(old) || isOver(old)) return null
  return { title: `Gasto com IA em ${percentOf(gauge)}%`, body: `${usd(gauge.spent)} de ${usd(gauge.limit)} em ${monthName(now)}.` }
}
