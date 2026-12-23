import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { basename, join } from 'node:path'
import { unzipSync } from 'fflate'
import type { AndroidDevice } from '../../shared/android'

const EXE = process.platform === 'win32' ? 'adb.exe' : 'adb'

interface ToolPackage {
  url: string
  sha256: string
}

/** Versão conferida da ferramenta oficial do Google. O SHA256 impede instalar um arquivo trocado no caminho. */
const PACKAGES: Partial<Record<NodeJS.Platform, ToolPackage>> = {
  win32: {
    url: 'https://dl.google.com/android/repository/platform-tools_r37.0.4-win.zip',
    sha256: '03970b47fa3fa4115287c1ed1a47226bbee4d7af467abf42b31ddcdbac02722a',
  },
  darwin: {
    url: 'https://dl.google.com/android/repository/platform-tools_r37.0.4-darwin.zip',
    sha256: 'afc79bd65189cd57bbd55ee86cecbf5ceac7df986eb44c089fe20b2797112045',
  },
  linux: {
    url: 'https://dl.google.com/android/repository/platform-tools_r37.0.4-linux.zip',
    sha256: 'dc3b78d8707b2163a510bc6a4715315e7735df71282d5112544fceeb96ad9ec8',
  },
}

/** A do Android Studio serve, e evita duas versões da ferramenta brigando pelo mesmo celular. */
export function findTool(folder: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const { SENTINELQA_ADB, ANDROID_HOME, ANDROID_SDK_ROOT, LOCALAPPDATA } = env
  if (SENTINELQA_ADB !== undefined) return existsSync(SENTINELQA_ADB) ? SENTINELQA_ADB : null
  const studio = process.platform === 'darwin' ? env['HOME'] && join(env['HOME'], 'Library', 'Android', 'sdk') : LOCALAPPDATA && join(LOCALAPPDATA, 'Android', 'Sdk')
  const sdks = [ANDROID_HOME, ANDROID_SDK_ROOT, studio, folder]
  return sdks.filter((sdk) => !!sdk).map((sdk) => join(sdk!, 'platform-tools', EXE)).find((path) => existsSync(path)) ?? null
}

export async function downloadTool(
  request: (url: string) => Promise<Response>,
  folder: string,
  onProgress: (percent: number) => void,
  source: ToolPackage | undefined = PACKAGES[process.platform],
): Promise<string> {
  if (!source) throw new Error('A ferramenta do Android não está disponível para este sistema.')
  const failed = 'A ferramenta não foi baixada. Confira a internet e tente de novo.'
  const response = await request(source.url).catch(() => null)
  if (!response?.ok || !response.body) throw new Error(failed)
  const total = Number(response.headers.get('content-length')) || 0
  const parts: Uint8Array[] = []
  let received = 0
  try {
    for await (const part of response.body as unknown as AsyncIterable<Uint8Array>) {
      parts.push(part)
      received += part.length
      if (total) onProgress(Math.min(99, Math.floor((received / total) * 100)))
    }
  } catch {
    throw new Error(failed)
  }
  const zip = Buffer.concat(parts)
  if (createHash('sha256').update(zip).digest('hex') !== source.sha256) {
    throw new Error('O arquivo baixado não é o oficial do Google e foi descartado. A rede pode estar trocando downloads.')
  }
  // Prepara ao lado e troca no fim: uma queda no meio não deixa uma ferramenta pela metade.
  const target = join(folder, 'platform-tools')
  const partial = join(folder, 'platform-tools.novo')
  rmSync(partial, { recursive: true, force: true })
  mkdirSync(partial, { recursive: true })
  for (const [name, data] of Object.entries(unzipSync(zip))) {
    // Só arquivos soltos da pasta esperada: nenhum caminho do pacote escolhe onde gravar.
    if (/^platform-tools\/[^/\\]+$/.test(name)) writeFileSync(join(partial, basename(name)), data, { mode: 0o755 })
  }
  if (!existsSync(join(partial, EXE))) throw new Error('O pacote baixado não tem a ferramenta esperada.')
  rmSync(target, { recursive: true, force: true })
  renameSync(partial, target)
  return join(target, EXE)
}

export function parseDevices(output: string): AndroidDevice[] {
  return output.split(/\r?\n/).flatMap((line) => {
    const [, serial, state, rest = ''] = /^(\S+)\s+(device|unauthorized|authorizing|connecting|offline|no permissions)\b(.*)$/.exec(line) ?? []
    if (!serial) return []
    const model = /\bmodel:(\S+)/.exec(rest)?.[1]?.replace(/_/g, ' ') ?? serial
    return [{ serial, model, state: state === 'device' ? 'pronto' : state === 'unauthorized' || state === 'authorizing' ? 'sem-autorizacao' : 'indisponivel' } as const]
  })
}

/** Texto que o shell do celular recebe como está, sem interpretar. */
export const shellQuote = (text: string) => `'${text.replace(/'/g, `'\\''`)}'`

/** Conversa com o adb, sempre com argumentos separados: nada passa pelo shell do computador. */
export class Adb {
  private ours = false
  private started: Promise<void> | null = null

  constructor(readonly path: string) {}

  /** O serviço do adb continua aberto depois do comando. Só encerramos o que nós abrimos. */
  private start(): Promise<void> {
    return (this.started ??= (async () => {
      const running = await new Promise<boolean>((resolve) => {
        const socket = connect({ host: '127.0.0.1', port: 5037, timeout: 1000 })
        const end = (yes: boolean) => (socket.destroy(), resolve(yes))
        socket.once('connect', () => end(true)).once('error', () => end(false)).once('timeout', () => end(false))
      })
      await new Promise<void>((resolve, reject) => {
        // Sem ligar as saídas: o serviço as herdaria, e o comando nunca terminaria.
        const child = spawn(this.path, ['start-server'], { stdio: 'ignore', windowsHide: true })
        child.once('error', () => reject(new Error('A ferramenta do Android não abriu. O antivírus ou a empresa pode bloqueá-la.')))
        child.once('exit', () => resolve())
      })
      this.ours = !running
    })().catch((error) => {
      this.started = null
      throw error
    }))
  }

  async run(args: string[], timeout = 30_000): Promise<string> {
    return (await this.bytes(args, timeout)).toString('utf8')
  }

  async bytes(args: string[], timeout = 30_000): Promise<Buffer> {
    await this.start()
    return new Promise((resolve, reject) => {
      execFile(this.path, args, { encoding: 'buffer', timeout, maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => {
        if (!error) return resolve(stdout)
        const text = `${stdout.toString('utf8').slice(0, 4000)}\n${stderr.toString('utf8').slice(0, 4000)}`.trim()
        reject(new Error(error.killed ? 'O celular demorou demais para responder.' : text || 'O celular não respondeu.'))
      })
    })
  }

  spawn(args: string[]): ChildProcess {
    return spawn(this.path, args, { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
  }

  /** Manda um comando que termina mesmo que o SentinelQA feche antes. */
  send(args: string[]): void {
    spawn(this.path, args, { stdio: 'ignore', windowsHide: true, detached: true }).once('error', () => {}).unref()
  }

  async devices(): Promise<AndroidDevice[]> {
    return parseDevices(await this.run(['devices', '-l'], 10_000))
  }

  stop(): void {
    if (this.ours) this.send(['kill-server'])
    this.ours = false
    this.started = null
  }
}
