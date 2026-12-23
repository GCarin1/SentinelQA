import type { Connector, Answer } from './agents/connectors'
import type { Store } from './store'
import { costOf, isOver, monthOver, monthStart, priceKey, stopsAtMonth, type SpendGauge, type SpendingView } from '../shared/spending'

/** Soma o gasto com IA deste computador e compara com os tetos. */
export class Spending {
  constructor(
    private store: Store,
    /** O gasto do mês mudou para todos os agentes. */
    private changed: () => void,
  ) {}

  /** Custo de uma resposta, ou de um pedido que falhou, já somado ao mês. */
  add(work: string, { id, name }: Pick<Connector, 'id' | 'name'>, model: string, answer: Pick<Answer, 'costUsd' | 'usage'>): number | null {
    // A resposta chegou depois de o aplicativo fechar.
    if (!this.store.isOpen) return null
    const cost = costOf(answer, this.store.settings().prices[priceKey(id, model)])
    this.store.addSpending(work, name, cost)
    this.changed()
    return cost
  }

  month(): number {
    return this.store.spentSince(monthStart().toISOString())
  }

  /** Teto do mês, quando há um e a conexão é cobrada. */
  monthGauge({ id }: Pick<Connector, 'id'>): SpendGauge | null {
    const limit = this.store.settings().spendLimits.month
    return limit === null || !stopsAtMonth(id) ? null : { kind: 'mes', spent: this.month(), limit }
  }

  /** Recusa um pedido novo quando o mês acabou. */
  check(connector: Pick<Connector, 'id'>): void {
    const gauge = this.monthGauge(connector)
    if (gauge && isOver(gauge)) throw new Error(`${monthOver(gauge.limit)}. Aumente o limite em Configurações ou use um modelo local.`)
  }

  view(): SpendingView {
    return { spent: this.month(), limit: this.store.settings().spendLimits.month, sources: this.store.spendingSince(monthStart().toISOString()) }
  }
}
