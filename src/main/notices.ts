import type { NoticeSettings } from '../shared/preferences'
import type { BatchResult } from '../shared/schedule'
import type { AgentState } from '../shared/types'
import { batchNotice, endedNotice, SCHEDULE_BROKEN, scheduledNotice, spendNotice, waitingNotice, wantsBatch, type NoticePlace, type NoticeTarget, type NoticeText } from '../shared/notices'

/** Agentes que terminam quase juntos viram um aviso só. */
const TOGETHER = 5_000

/** Decide o que vira aviso do computador. Só avisa com o aplicativo fora da frente. */
export class Notices {
  /** Última pergunta avisada de cada agente. */
  private asked = new Map<number, string>()
  private ended: AgentState[] = []
  private timer: NodeJS.Timeout | undefined

  constructor(
    private options: {
      settings: () => NoticeSettings
      /** O SentinelQA não está à frente. */
      away: () => boolean
      show: (text: NoticeText & { silent: boolean }, target: NoticeTarget) => void
      project: () => NoticeTarget['project']
    },
    /** Gasto do mês na última conferência. */
    private spent = 0,
  ) {}

  private send(wanted: boolean, text: NoticeText, place: NoticePlace): void {
    if (wanted && this.options.away()) this.options.show({ ...text, silent: !this.options.settings().sound }, { place, project: this.options.project() })
  }

  batch(result: BatchResult): void {
    this.send(wantsBatch(this.options.settings().batch, result), batchNotice(result), { to: 'testes', result })
  }

  scheduled(result: BatchResult): void {
    this.send(wantsBatch(this.options.settings().batch, result), scheduledNotice(result), { to: 'testes', result })
  }

  scheduleBroken(error: string): void {
    this.send(this.options.settings().batch !== 'nunca', SCHEDULE_BROKEN, { to: 'testes', result: null, error })
  }

  waiting(agent: AgentState): void {
    const question = `${agent.paused} ${agent.waiting}`
    if (this.asked.get(agent.id) === question || !this.options.away()) return
    this.asked.set(agent.id, question)
    this.send(this.options.settings().waiting, waitingNotice(agent), { to: 'agente', agent: agent.id })
  }

  agentEnded(agent: AgentState): void {
    // Sem limite de rodadas, quem conduz é a IDE, e a pessoa acompanha por lá.
    if (agent.turns === null) return
    this.ended.push(agent)
    this.timer ??= setTimeout(() => {
      const agents = this.ended
      this.ended = []
      this.timer = undefined
      this.send(this.options.settings().waiting, endedNotice(agents), { to: 'agente', agent: agents.length === 1 ? agents[0]!.id : null })
    }, TOGETHER)
  }

  /** O gasto do mês mudou. */
  spending(spent: number, limit: number | null): void {
    const text = limit === null ? null : spendNotice(this.spent, { spent, limit })
    this.spent = spent
    if (text) this.send(this.options.settings().spend, text, { to: 'gastos' })
  }

  stop(): void {
    clearTimeout(this.timer)
  }
}
