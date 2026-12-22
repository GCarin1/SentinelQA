import { randomBytes, timingSafeEqual } from 'node:crypto'
import { rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { Handshake } from '../../shared/ide'

/** Uma IDE conectada. `close` devolve o que ela deixou em andamento. */
export interface IdeSession {
  call(tool: string, args: Record<string, unknown>): Promise<string>
  close(): void
}

const HELLO_TIMEOUT = 5_000
const sameToken = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

/** Canal local entre o servidor MCP e o aplicativo. O nome e o segredo mudam a cada abertura. */
export class IdeServer {
  private server: Server
  private sockets = new Set<Socket>()
  private online: string[] = []
  private stopped = false

  constructor(
    private file: string,
    private createSession: (client: string) => IdeSession,
    private onOnline: (clients: string[]) => void,
  ) {
    this.server = createServer((socket) => this.accept(socket))
  }

  private handshake: Handshake = { path: '', token: randomBytes(32).toString('hex') }

  start(): Promise<void> {
    const name = `sentinelqa-${randomBytes(12).toString('hex')}`
    const path = process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : join(tmpdir(), `${name}.sock`)
    this.handshake.path = path
    return new Promise((resolve, reject) => {
      this.server.once('error', reject)
      this.server.listen(path, () => {
        // Apagar antes garante a permissão restrita mesmo se o arquivo já existia.
        rmSync(this.file, { force: true })
        writeFileSync(this.file, JSON.stringify(this.handshake), { mode: 0o600 })
        resolve()
      })
    })
  }

  stop(): void {
    this.stopped = true
    this.sockets.forEach((socket) => socket.destroy())
    this.server.close()
    rmSync(this.file, { force: true })
  }

  private accept(socket: Socket): void {
    this.sockets.add(socket)
    let session: IdeSession | null = null
    let client = ''
    // Uma chamada por vez: as ações dependem da página que a anterior deixou.
    let queue = Promise.resolve()
    const timer = setTimeout(() => socket.destroy(), HELLO_TIMEOUT)
    socket.on('error', () => {}) // O evento close vem em seguida.
    socket.on('close', () => {
      clearTimeout(timer)
      this.sockets.delete(socket)
      if (!session || this.stopped) return
      session.close()
      this.online.splice(this.online.indexOf(client), 1)
      this.onOnline([...this.online])
    })
    const reply = (message: object) => void (socket.writable && socket.write(JSON.stringify(message) + '\n'))

    createInterface({ input: socket }).on('line', (line) => {
      let message: Record<string, unknown>
      try {
        message = JSON.parse(line)
      } catch {
        return void socket.destroy()
      }
      if (!session) {
        if (!sameToken(String(message['token']), this.handshake.token)) return void socket.destroy()
        clearTimeout(timer)
        client = String(message['client'])
        session = this.createSession(client)
        this.online.push(client)
        return this.onOnline([...this.online])
      }
      const current = session
      queue = queue
        .then(() => current.call(String(message['tool']), (message['args'] ?? {}) as Record<string, unknown>))
        .then(
          (text) => reply({ id: message['id'], text }),
          (error: Error) => reply({ id: message['id'], error: error.message }),
        )
    })
  }
}
