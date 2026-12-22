import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'

export interface RunResult {
  code: number | null
  stdout: string
  stderr: string
}

const windows = process.platform === 'win32'

/** Pastas em que os instaladores oficiais colocam os CLIs, para quando o PATH do app estiver desatualizado. */
function searchDirs(): string[] {
  const home = homedir()
  const extra = windows
    ? [
        join(home, '.local', 'bin'),
        join(process.env['LOCALAPPDATA'] ?? join(home, 'AppData', 'Local'), 'cursor-agent'),
        join(process.env['APPDATA'] ?? join(home, 'AppData', 'Roaming'), 'npm'),
      ]
    : [join(home, '.local', 'bin')]
  return [...(process.env['PATH'] ?? '').split(delimiter).filter(Boolean), ...extra]
}

export function findCommand(names: string[]): string | null {
  const suffixes = windows ? ['.exe', '.cmd'] : ['']
  for (const name of names) {
    for (const dir of searchDirs()) {
      for (const suffix of suffixes) {
        const file = join(dir, name + suffix)
        if (existsSync(file)) return file
      }
    }
  }
  return null
}

/**
 * Executa um CLI oficial. As variáveis com chave de API são retiradas para que a
 * conexão por assinatura nunca seja cobrada como API sem o usuário perceber.
 */
export function run(
  file: string,
  args: string[],
  options: { cwd: string; input?: string; timeoutMs: number; signal?: AbortSignal },
): Promise<RunResult> {
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (/^(ANTHROPIC_(API_KEY|AUTH_TOKEN)|CURSOR_API_KEY(_FILE)?|GROK_BUILD_API_KEY|CLAUDECODE)$/i.test(key)) {
      delete env[key]
    }
  }
  // O Windows só executa .cmd através do cmd.exe, que não escapa argumentos sozinho.
  const shell = windows && file.toLowerCase().endsWith('.cmd')
  if (shell && args.some((arg) => /["%\r\n]/.test(arg))) throw new Error('Argumento inválido para o CLI.')

  return new Promise((resolve, reject) => {
    const child = spawn(shell ? `"${file}"` : file, shell ? args.map((arg) => `"${arg}"`) : args, {
      cwd: options.cwd,
      env,
      shell,
      windowsHide: true,
    })
    let stdout = ''
    let stderr = ''
    const stop = (reason: string) => {
      // No Windows o CLI pode estar atrás de um cmd.exe: encerra a árvore inteira.
      if (windows && child.pid) spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true })
      else child.kill('SIGKILL')
      done()
      reject(new Error(reason))
    }
    const onAbort = () => stop('Execução interrompida.')
    const timer = setTimeout(
      () => stop('A IA demorou demais para responder. Tente de novo ou escolha outro modelo.'),
      options.timeoutMs,
    )
    const done = () => {
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
    }
    options.signal?.addEventListener('abort', onAbort)
    if (options.signal?.aborted) onAbort()
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk))
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk))
    child.on('error', (error) => {
      done()
      reject(error)
    })
    child.on('close', (code) => {
      done()
      resolve({ code, stdout, stderr })
    })
    // O processo pode terminar antes de ler tudo; o código de saída já conta essa história.
    child.stdin.on('error', () => {})
    child.stdin.end(options.input ?? '')
  })
}
