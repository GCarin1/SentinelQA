import { execPath } from 'node:process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import type { IdeClientId, IdeClientStatus } from '../../shared/ide'
import { findCommand, run } from '../agents/run'

const NAME = 'sentinelqa'
const CLI_TIMEOUT = 30_000

type Json = Record<string, unknown>

/** Como a IDE inicia o servidor: o próprio executável do aplicativo, em modo Node, sem depender de um Node instalado. */
export interface Launch {
  command: string
  args: string[]
  env: Record<string, string>
}

export const launchFor = (script: string, handshakeFile: string): Launch => ({
  command: execPath,
  args: [script, handshakeFile],
  env: { ELECTRON_RUN_AS_NODE: '1' },
})

interface FileClient {
  name: string
  hint: string
  file: string
  /** Pasta que só existe quando a IDE está instalada. */
  installed: string
  root: 'mcpServers' | 'servers'
  extra: Json
}

function fileClients(): Record<Exclude<IdeClientId, 'claude'>, FileClient> {
  const home = homedir()
  const vscode =
    process.platform === 'win32'
      ? join(process.env['APPDATA'] ?? join(home, 'AppData', 'Roaming'), 'Code', 'User')
      : join(process.env['XDG_CONFIG_HOME'] ?? join(home, '.config'), 'Code', 'User')
  return {
    cursor: {
      name: 'Cursor',
      hint: 'Vale para todos os projetos.',
      file: join(home, '.cursor', 'mcp.json'),
      installed: join(home, '.cursor'),
      root: 'mcpServers',
      extra: {},
    },
    copilot: {
      name: 'VS Code com Copilot',
      hint: 'Formato atual do VS Code, que também atende o Copilot CLI.',
      file: join(process.env['COPILOT_HOME'] ?? join(home, '.copilot'), 'mcp-config.json'),
      installed: vscode,
      root: 'mcpServers',
      extra: { tools: ['*'] },
    },
    vscode: {
      name: 'VS Code, formato anterior',
      hint: 'Use se as ferramentas não aparecerem com a opção acima.',
      file: join(vscode, 'mcp.json'),
      installed: vscode,
      root: 'servers',
      extra: {},
    },
  }
}

/** Lê a configuração da IDE. Um arquivo que não dá para entender nunca é regravado. */
function readConfig(file: string): Json {
  const text = existsSync(file) ? readFileSync(file, 'utf8').replace(/^\uFEFF/, '') : ''
  if (!text.trim()) return {}
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error(`${file} tem comentários ou um erro de formato e não foi alterado. Cole a configuração manual nele.`)
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${file} não tem o formato esperado e não foi alterado.`)
  return value as Json
}

function serversOf(config: Json, { root, file }: FileClient): Json {
  const servers = config[root] ?? {}
  if (typeof servers !== 'object' || Array.isArray(servers)) throw new Error(`${file} não tem o formato esperado e não foi alterado.`)
  return servers as Json
}

export class IdeRegistry {
  constructor(private launch: Launch) {}

  /** Configuração para colar à mão, no formato que a maioria dos clientes usa. */
  get manual(): string {
    return JSON.stringify({ mcpServers: { [NAME]: { type: 'stdio', ...this.launch } } }, null, 2)
  }

  status(): Promise<IdeClientStatus[]> {
    const files = Object.entries(fileClients()).map(([id, client]) => this.fileStatus(id as IdeClientId, client))
    return Promise.all([...files, this.claudeStatus()])
  }

  async connect(id: IdeClientId): Promise<void> {
    if (id === 'claude') {
      // O CLI recusa um nome repetido: tira o registro antigo antes de gravar o atual.
      await this.claude(['mcp', 'remove', '--scope', 'user', NAME])
      const { command, args, env } = this.launch
      const variables = Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`])
      const result = await this.claude(['mcp', 'add', '--scope', 'user', NAME, ...variables, '--', command, ...args])
      if (result.code !== 0) throw new Error(`O Claude Code não aceitou a conexão: ${(result.stderr || result.stdout).trim().slice(0, 300)}`)
      return
    }
    const client = fileClients()[id]
    const config = readConfig(client.file)
    this.write(client, config, { ...serversOf(config, client), [NAME]: this.entry(client) })
  }

  async disconnect(id: IdeClientId): Promise<void> {
    if (id === 'claude') return void (await this.claude(['mcp', 'remove', '--scope', 'user', NAME]))
    const client = fileClients()[id]
    const config = readConfig(client.file)
    const { [NAME]: _removed, ...others } = serversOf(config, client)
    this.write(client, config, others)
  }

  private entry({ extra }: FileClient): Json {
    return { type: 'stdio', ...this.launch, ...extra }
  }

  private write({ file, root }: FileClient, config: Json, servers: Json): void {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify({ ...config, [root]: servers }, null, 2) + '\n')
  }

  private fileStatus(id: IdeClientId, client: FileClient): IdeClientStatus {
    const base = { id, name: client.name, hint: client.hint, detail: null }
    if (!existsSync(client.installed)) return { ...base, state: 'nao-instalado' }
    try {
      const saved = serversOf(readConfig(client.file), client)[NAME]
      if (!saved) return { ...base, state: 'disponivel' }
      if (isDeepStrictEqual(saved, this.entry(client))) return { ...base, state: 'conectado' }
      return { ...base, state: 'disponivel', detail: 'A conexão aponta para outra instalação do SentinelQA. Conecte de novo.' }
    } catch (error) {
      return { ...base, state: 'erro', detail: (error as Error).message }
    }
  }

  private async claudeStatus(): Promise<IdeClientStatus> {
    const base = { id: 'claude' as const, name: 'Claude Code', hint: 'Terminal, extensão do VS Code e aplicativo.', detail: null }
    if (!findCommand(['claude'])) return { ...base, state: 'nao-instalado' }
    try {
      const { code, stdout } = await this.claude(['mcp', 'get', NAME])
      if (code !== 0) return { ...base, state: 'disponivel' }
      if (stdout.includes(this.launch.args[0]!)) return { ...base, state: 'conectado' }
      return { ...base, state: 'disponivel', detail: 'A conexão aponta para outra instalação do SentinelQA. Conecte de novo.' }
    } catch (error) {
      return { ...base, state: 'erro', detail: (error as Error).message }
    }
  }

  private claude(args: string[]) {
    const file = findCommand(['claude'])
    if (!file) throw new Error('O Claude Code não está instalado.')
    return run(file, args, { cwd: tmpdir(), timeoutMs: CLI_TIMEOUT })
  }
}
