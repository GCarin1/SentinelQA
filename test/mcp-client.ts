import { spawn, type ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'

export interface Launch {
  command: string
  args: string[]
  env: Record<string, string>
}

/** Faz o papel da IDE: inicia o servidor pela configuração gravada e fala MCP com ele. */
export class McpClient {
  private child: ChildProcess
  private waiting = new Map<number, (message: any) => void>()
  private nextId = 1

  constructor({ command, args, env }: Launch, private name: string) {
    this.child = spawn(command, args, { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'inherit'] })
    createInterface({ input: this.child.stdout! }).on('line', (line) => {
      const message = JSON.parse(line)
      this.waiting.get(message.id)?.(message)
    })
  }

  request(method: string, params: object = {}): Promise<any> {
    const id = this.nextId++
    return new Promise((resolve) => {
      this.waiting.set(id, resolve)
      this.child.stdin!.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    })
  }

  async start(): Promise<any> {
    const { result } = await this.request('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: this.name, version: '1' },
    })
    this.child.stdin!.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
    return result
  }

  /** Texto da ferramenta. Um erro dela vira exceção. */
  async tool(name: string, args: object = {}): Promise<string> {
    const { result, error } = await this.request('tools/call', { name, arguments: args })
    if (error || result.isError) throw new Error(error?.message ?? result.content[0].text)
    return result.content[0].text
  }

  stop(): void {
    this.child.kill()
  }
}
