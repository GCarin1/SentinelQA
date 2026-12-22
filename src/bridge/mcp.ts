// Servidor MCP que a IDE inicia. Conversa com ela por stdin e stdout e repassa cada
// ferramenta ao aplicativo aberto. Sem o aplicativo, a lista de ferramentas continua disponível.
import { readFileSync } from 'node:fs'
import { connect, type Socket } from 'node:net'
import { createInterface } from 'node:readline'
import { IDE_INSTRUCTIONS, IDE_TOOLS, type Handshake } from '../shared/ide'

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

interface Message {
  id?: number | string
  method?: string
  params?: Record<string, unknown>
}

const handshakeFile = process.argv[2] ?? ''
const pending = new Map<number, { resolve: (text: string) => void; reject: (error: Error) => void }>()
/** Nome gravado na configuração da IDE. Sem ele, vale o que o programa informa. */
const known = process.argv[3]
/** Como cada IDE se apresenta em uma conexão feita antes de a configuração levar o nome. */
const ALIAS: Record<string, string> = { 'claude-code': 'claude', 'cursor-vscode': 'cursor', 'Visual Studio Code': 'vscode' }
let client = known ?? 'IDE'
let socket: Promise<Socket> | null = null
let nextId = 1

function link(): Promise<Socket> {
  socket ??= new Promise<Socket>((resolve, reject) => {
    const closed = new Error('O SentinelQA não está aberto. Peça ao usuário para abrir o aplicativo e tente de novo.')
    let handshake: Handshake
    try {
      handshake = JSON.parse(readFileSync(handshakeFile, 'utf8'))
    } catch {
      socket = null
      return reject(closed)
    }
    const connection = connect(handshake.path)
    connection.on('connect', () => {
      connection.write(JSON.stringify({ token: handshake.token, client }) + '\n')
      resolve(connection)
    })
    connection.on('error', () => {}) // O evento close vem em seguida.
    connection.on('close', () => {
      socket = null
      reject(closed)
      for (const call of pending.values()) call.reject(new Error('O SentinelQA foi fechado durante a execução.'))
      pending.clear()
    })
    createInterface({ input: connection }).on('line', (line) => {
      const { id, text, error } = JSON.parse(line) as { id: number; text?: string; error?: string }
      const call = pending.get(id)
      pending.delete(id)
      if (error === undefined) call?.resolve(text ?? '')
      else call?.reject(new Error(error))
    })
  })
  return socket
}

/** Chamadas em andamento, pelo id que a IDE usou. */
const running = new Map<unknown, number>()

async function call(tool: string, args: unknown, request: unknown): Promise<string> {
  const connection = await link()
  const id = nextId++
  running.set(request, id)
  return new Promise<string>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    connection.write(JSON.stringify({ id, tool, args }) + '\n')
  }).finally(() => running.delete(request))
}

class RpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message)
  }
}

async function answer({ id, method, params = {} }: Message): Promise<unknown> {
  switch (method) {
    case 'initialize': {
      const name = String((params['clientInfo'] as { name?: string } | undefined)?.name ?? client).slice(0, 60)
      client = known ?? ALIAS[name] ?? name
      const asked = String(params['protocolVersion'])
      return {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'sentinelqa', title: 'SentinelQA', version: '1.0.0' },
        instructions: IDE_INSTRUCTIONS,
      }
    }
    case 'ping':
      return {}
    case 'tools/list':
      // Sem isto, o Claude Code troca um pedido com mais de 50 mil caracteres por um arquivo, que o agente não deve abrir.
      return { tools: IDE_TOOLS.map((tool) => ({ ...tool, _meta: { 'anthropic/maxResultSizeChars': 500_000 } })) }
    case 'tools/call': {
      const name = String(params['name'])
      if (!IDE_TOOLS.some((tool) => tool.name === name)) throw new RpcError(-32602, `Ferramenta desconhecida: ${name}`)
      try {
        return { content: [{ type: 'text', text: await call(name, params['arguments'] ?? {}, id) }] }
      } catch (error) {
        return { content: [{ type: 'text', text: (error as Error).message }], isError: true }
      }
    }
    default:
      throw new RpcError(-32601, `Método não suportado: ${method}`)
  }
}

const send = (message: object) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')

createInterface({ input: process.stdin })
  .on('line', (line) => {
    if (!line.trim()) return
    let message: Message
    try {
      message = JSON.parse(line)
    } catch {
      return send({ id: null, error: { code: -32700, message: 'JSON inválido' } })
    }
    if (message.method === 'notifications/cancelled') {
      const cancel = running.get(message.params?.['requestId'])
      if (cancel !== undefined) void socket?.then((connection) => connection.write(JSON.stringify({ cancel }) + '\n'), () => {})
      return
    }
    // Sem id é notificação, e com id mas sem método é resposta: nenhuma das duas pede retorno.
    if (message.id === undefined || message.id === null || !message.method) return
    const { id } = message
    answer(message).then(
      (result) => send({ id, result }),
      (error: Error) => send({ id, error: { code: error instanceof RpcError ? error.code : -32603, message: error.message } }),
    )
  })
  .on('close', () => process.exit(0))
