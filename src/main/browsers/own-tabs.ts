import type { ConnectOverCDPTransport } from 'playwright-core'

interface Message {
  id?: number
  method?: string
  sessionId?: string
  params?: any
  result?: any
  error?: { message: string }
}

/** Números próprios, longe dos que o Playwright usa. */
const FIRST_ID = 1_000_000_000

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

/**
 * Fica entre o Playwright e o navegador da pessoa. O Playwright se ligaria a todas as abas abertas; aqui ele só recebe
 * as que o SentinelQA abriu e as que elas abriram. As outras não são ligadas, lidas nem fechadas.
 */
export class OwnTabs implements ConnectOverCDPTransport {
  onmessage?: (message: object) => void
  onclose?: (reason?: string) => void
  /** Cada aba do SentinelQA, com a aba de que o trabalho partiu. */
  private own = new Map<string, string>()
  /** Trabalhos que terminaram. Uma aba que eles ainda abram é fechada ao nascer. */
  private ended = new Set<string>()
  private creating = new Set<Promise<Message>>()
  private closing = false
  private nextId = FIRST_ID
  private waiting = new Map<number, (message: Message) => void>()
  private closed = false

  constructor(private socket: WebSocket) {
    socket.addEventListener('message', ({ data }) => this.receive(JSON.parse(String(data)) as Message))
    socket.addEventListener('close', () => this.end())
  }

  send(message: object): void {
    const { id, method, sessionId, params } = message as Message
    if (sessionId) return this.write(message)
    switch (method) {
      case 'Target.setAutoAttach':
        // Só avisa que uma aba nasceu. Quem decide se liga é `receive`.
        return void this.ask('Target.setDiscoverTargets', { discover: true }).then((answer) => this.answer(id!, answer))
      case 'Target.createTarget': {
        if (this.closing) return this.answer(id!, { error: { message: 'A ligação está sendo desligada.' } })
        const created = this.create(params)
        this.creating.add(created)
        return void created.then((answer) => {
          this.creating.delete(created)
          this.answer(id!, answer)
        })
      }
      // O navegador é da pessoa.
      case 'Browser.close':
        return this.answer(id!, { result: {} })
      case 'Target.attachToTarget':
      case 'Target.closeTarget':
      case 'Target.activateTarget':
        if (!this.own.has(params.targetId)) return this.answer(id!, { error: { message: 'Esta aba não é do SentinelQA.' } })
    }
    this.write(message)
  }

  /** Fecha as abas do SentinelQA e se desliga. */
  close(): void {
    void this.finish()
  }

  /** Termina quando os pedidos de fechar as abas saíram. */
  async finish(): Promise<void> {
    if (this.closed || this.closing) return
    this.closing = true
    // Uma aba pedida agora há pouco também precisa ser fechada.
    await Promise.race([Promise.all(this.creating), pause(1000)])
    const gone = new Promise((done) => this.socket.addEventListener('close', done, { once: true }))
    for (const targetId of this.own.keys()) this.write({ id: this.nextId++, method: 'Target.closeTarget', params: { targetId } })
    this.socket.close()
    this.end()
    await Promise.race([gone, pause(1000)])
  }

  /** Fecha a aba de um trabalho e as que ela abriu, mesmo as que o Playwright ainda não mostrou. */
  async closeWork(root: string): Promise<void> {
    this.ended.add(root)
    await Promise.all([...this.own].filter(([, from]) => from === root).map(([targetId]) => this.ask('Target.closeTarget', { targetId })))
  }

  private async create(params: object): Promise<Message> {
    // Em uma janela só dele, o teste não disputa a tela com as abas da pessoa.
    const created = await this.ask('Target.createTarget', { ...params, newWindow: true })
    if (created.result) await this.attach(created.result.targetId, created.result.targetId)
    return created
  }

  private async attach(targetId: string, root: string): Promise<void> {
    this.own.set(targetId, root)
    if (this.ended.has(root) || this.closing) return void (await this.ask('Target.closeTarget', { targetId }))
    await this.ask('Target.attachToTarget', { targetId, flatten: true })
  }

  private receive(message: Message): void {
    const { id, method, sessionId, params } = message
    const waiting = id === undefined ? undefined : this.waiting.get(id)
    if (waiting) {
      this.waiting.delete(id!)
      return waiting(message)
    }
    if (id !== undefined && id >= FIRST_ID) return
    if (id === undefined && !sessionId) {
      const target: { targetId?: string; type?: string; openerId?: string } | undefined = params?.targetInfo
      const root = target?.openerId && this.own.get(target.openerId)
      if (method === 'Target.targetCreated' && target?.type === 'page' && root) void this.attach(target.targetId!, root)
      if (method === 'Target.targetDestroyed') this.own.delete(params.targetId)
      if (method === 'Target.attachedToTarget' && !this.own.has(target!.targetId!)) return
      if (/^Target\.target(Created|Destroyed|InfoChanged|Crashed)$/.test(method!)) return
    }
    this.onmessage?.(message)
  }

  private ask(method: string, params: object): Promise<Message> {
    if (this.closed) return Promise.resolve({ error: { message: 'A ligação com o navegador terminou.' } })
    const id = this.nextId++
    return new Promise((resolve) => {
      this.waiting.set(id, resolve)
      this.write({ id, method, params })
    })
  }

  private answer(id: number, { result, error }: Message): void {
    // O Playwright espera a resposta depois de `send` voltar.
    queueMicrotask(() => this.onmessage?.(error ? { id, error } : { id, result }))
  }

  private write(message: object): void {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message))
  }

  private end(): void {
    if (this.closed) return
    this.closed = true
    // Ninguém fica esperando uma resposta que não vem mais.
    for (const resolve of this.waiting.values()) resolve({ error: { message: 'A ligação com o navegador terminou.' } })
    this.waiting.clear()
    this.onclose?.()
  }
}
