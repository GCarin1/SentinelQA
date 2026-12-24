import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { anthropicUse, type TokenUse } from '../../shared/budget'
import type { CliConnectorId, ConnectorId } from '../../shared/connectors'
import type { ConnectorStatus, ModelOption } from '../../shared/types'
import { findCommand, run, type RunResult } from './run'

const ANSWER_TIMEOUT = 180_000
const STATUS_TIMEOUT = 30_000

export interface Answer {
  text: string
  /** Custo estimado em dólar, quando a conexão informa. */
  costUsd: number | null
  usage?: TokenUse
  /** Só quando a conexão não informa o consumo: calculado pelo tamanho do texto, e o custo também. */
  estimatedTokens?: number
  /** Modelo usado, quando `model` do pedido diz outra coisa, como a IDE. */
  model?: string
}

type Spent = Pick<Answer, 'costUsd' | 'usage'>

/** Uma resposta que não serve também gastou tokens: o consumo segue junto do erro. */
export function spent(error: unknown, { costUsd, usage }: Spent): Error {
  return Object.assign(error as Error, { costUsd, ...(usage && { usage }) })
}

export function spentOn(error: unknown): Spent {
  const { costUsd = null, usage } = error as Partial<Spent>
  return { costUsd, ...(usage && { usage }) }
}

export interface Connector {
  id: ConnectorId
  name: string
  status(): Promise<ConnectorStatus>
  /** Já está falando com o aplicativo: não é preciso verificar. */
  online?(model: string): boolean
  /**
   * Envia um pedido de texto e devolve o texto da resposta. A IA não recebe ferramentas de escrita.
   * `fixed` é o tamanho do começo que se repete nos próximos pedidos, para a conexão que sabe reaproveitá-lo.
   */
  ask(prompt: string, model: string, signal?: AbortSignal, fixed?: number): Promise<Answer>
}

/** Pasta vazia e descartável: o CLI não enxerga nenhum projeto do usuário. */
async function inTempDir<T>(work: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), 'sentinelqa-'))
  try {
    return await work(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}

function modelArgs(model: string): string[] {
  if (!model) return []
  if (!/^[\w.\-[\]=,:/]+$/.test(model)) throw new Error('Nome de modelo inválido.')
  return ['--model', model]
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function answer(name: string, result: RunResult): Answer {
  const json = parseJson(result.stdout)
  const cost = json?.['total_cost_usd']
  const used: Spent = { costUsd: typeof cost === 'number' ? cost : null, ...anthropicUse(json?.['usage']) }
  if (json && json['is_error'] !== true && typeof json['result'] === 'string' && json['result']) return { text: json['result'], ...used }
  const reason = String(json?.['result'] ?? '') || result.stderr.trim() || result.stdout.trim()
  throw spent(new Error(`${name} não respondeu: ${reason.slice(0, 400) || `código de saída ${result.code}`}`), used)
}

const CLAUDE_MODELS: ModelOption[] = [
  { id: 'sonnet', label: 'Sonnet (mais recente)' },
  { id: 'opus', label: 'Opus (mais recente)' },
  { id: 'haiku', label: 'Haiku (mais recente)' },
  { id: 'fable', label: 'Fable (mais recente)' },
]

const claude: Connector = {
  id: 'claude',
  name: 'Claude',
  async status() {
    const base = { id: this.id, name: this.name, models: CLAUDE_MODELS }
    const file = findCommand(['claude'])
    if (!file) return { ...base, state: 'nao-instalado', detail: 'Instale o Claude Code e entre com a sua conta.' }
    return inTempDir(async (cwd) => {
      const [auth, help] = await Promise.all([
        run(file, ['auth', 'status'], { cwd, timeoutMs: STATUS_TIMEOUT }),
        run(file, ['--help'], { cwd, timeoutMs: STATUS_TIMEOUT }),
      ])
      if (!help.stdout.includes('--tools')) {
        return { ...base, state: 'incompativel', detail: 'Atualize o Claude Code para uma versão mais recente.' }
      }
      if (parseJson(auth.stdout)?.['loggedIn'] !== true) {
        return { ...base, state: 'sem-login', detail: 'Abra o Claude Code uma vez e entre com a sua conta.' }
      }
      return { ...base, state: 'pronto', detail: 'Usando a conta já conectada ao Claude Code.' }
    })
  },
  async ask(prompt, model, signal) {
    const file = findCommand(['claude'])
    if (!file) throw new Error('O Claude Code não está instalado.')
    return inTempDir(async (cwd) => {
      // Lista de ferramentas vazia: o conteúdo capturado da página não consegue acionar nada.
      const args = ['-p', '--output-format', 'json', '--strict-mcp-config', ...modelArgs(model), '--tools', '']
      return answer(this.name, await run(file, args, { cwd, input: prompt, timeoutMs: ANSWER_TIMEOUT, signal }))
    })
  },
}

/** Saída de `agent models`: uma linha "id - Nome (default)" por modelo. */
export function parseCursorModels(output: string): ModelOption[] {
  return output
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split('\n')
    .flatMap((line) => {
      const match = /^\s*([\w.\-[\]=,:/]+)\s+-\s+(.+?)\s*$/.exec(line)
      return match ? [{ id: match[1]!, label: match[2]! }] : []
    })
}

const cursor: Connector = {
  id: 'cursor',
  name: 'Cursor',
  async status() {
    const base = { id: this.id, name: this.name, models: [] as ModelOption[] }
    const file = findCommand(['cursor-agent'])
    if (!file) return { ...base, state: 'nao-instalado', detail: 'Instale o CLI do Cursor e entre com a sua conta.' }
    return inTempDir(async (cwd) => {
      const auth = await run(file, ['status', '--format', 'json'], { cwd, timeoutMs: STATUS_TIMEOUT })
      if (parseJson(auth.stdout)?.['isAuthenticated'] !== true) {
        return { ...base, state: 'sem-login', detail: 'Execute "cursor-agent login" uma vez para entrar com a sua conta.' }
      }
      const models = await run(file, ['models'], { cwd, timeoutMs: STATUS_TIMEOUT })
      return {
        ...base,
        state: 'pronto',
        detail: 'Usando a conta já conectada ao CLI do Cursor.',
        models: parseCursorModels(models.stdout),
      }
    })
  },
  async ask(prompt, model, signal) {
    const file = findCommand(['cursor-agent'])
    if (!file) throw new Error('O CLI do Cursor não está instalado.')
    return inTempDir(async (cwd) => {
      // O pedido vai em arquivo: o texto pode ser longo demais para a linha de comando do Windows.
      writeFileSync(join(cwd, 'pedido.md'), prompt)
      const args = [
        '-p',
        '--output-format',
        'json',
        '--mode',
        'ask',
        '--trust',
        ...modelArgs(model),
        'Leia o arquivo pedido.md da pasta atual e responda exatamente no formato que ele pede.',
      ]
      return answer(this.name, await run(file, args, { cwd, timeoutMs: ANSWER_TIMEOUT, signal }))
    })
  },
}

export const connectors: Record<CliConnectorId, Connector> = { claude, cursor }
