import { nextRun, type Schedule } from '../shared/schedule'

const CHECK_EVERY = 15_000

/** Dispara a execução agendada enquanto o aplicativo está aberto. */
export class Scheduler {
  private current = ''
  private schedule: Schedule | null = null
  private due: Date | null = null
  private timer: NodeJS.Timeout | null = null

  constructor(
    private run: (schedule: Schedule) => void,
    /** Com outros testes rodando, a execução espera a vez em vez de se perder. */
    private free: () => boolean = () => true,
    private now: () => Date = () => new Date(),
  ) {}

  set(schedule: Schedule): void {
    // Salvar outra preferência não pode adiar um horário que acabou de chegar.
    const text = JSON.stringify(schedule)
    if (text === this.current) return
    this.current = text
    this.schedule = schedule
    this.due = nextRun(schedule, this.now())
    // Consultar o relógio, em vez de um único temporizador longo, resiste a suspensão e troca de horário.
    this.timer ??= setInterval(() => this.tick(), CHECK_EVERY)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.due = null
  }

  tick(): void {
    const now = this.now()
    if (!this.schedule || !this.due || now < this.due || !this.free()) return
    this.due = nextRun(this.schedule, now)
    this.run(this.schedule)
  }
}
