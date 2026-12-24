import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { constants } from 'node:os'
import { cleanMessage, cleanStack, MAX_ERRORS, vocabulary, type ErrorEntry } from '../shared/diagnostic'

const MAX_FILE = 64 * 1024

const isEntry = (value: unknown): value is ErrorEntry => {
  const { at, place, message, stack } = (value ?? {}) as ErrorEntry
  return [at, place, message].every((text) => typeof text === 'string') && !Number.isNaN(Date.parse(at)) && Array.isArray(stack) && stack.every((line) => typeof line === 'string')
}

/** Últimos erros do aplicativo, em um arquivo pequeno. O texto é limpo antes de ser gravado. */
export class ErrorLog {
  private words: ReadonlySet<string> | null = null
  private last = { raw: '', at: 0 }

  constructor(
    private file: string,
    private options: {
      /** Arquivo com o código do aplicativo, de onde vêm as palavras que podem ficar. */
      code: string
      /** Nomes e valores guardados pela pessoa. */
      names: () => string[]
    },
  ) {}

  entries(): ErrorEntry[] {
    if (!existsSync(this.file)) return []
    return readFileSync(this.file, 'utf8')
      .split('\n')
      .flatMap((line) => {
        try {
          const entry: unknown = JSON.parse(line)
          return isEntry(entry) ? [entry] : []
        } catch {
          return []
        }
      })
      .slice(-MAX_ERRORS)
  }

  /** Nunca lança: um erro ao anotar esconderia o erro de verdade. */
  add(place: string, error: unknown, now = new Date()): void {
    try {
      const { message, stack = '' } = error instanceof Error ? error : { message: String(error) }
      // Um erro que se repete sem parar não toma o lugar dos outros nem ocupa o disco.
      const raw = `${place} ${message}`
      if (raw === this.last.raw && now.getTime() - this.last.at < 60_000) return
      this.last = { raw, at: now.getTime() }
      this.words ??= vocabulary(this.code(), Object.keys(constants.errno))
      const entry: ErrorEntry = { at: now.toISOString(), place, message: cleanMessage(message, this.options.names(), this.words), stack: cleanStack(stack, this.words) }
      const lines = [...this.entries(), entry].slice(-MAX_ERRORS).map((item) => JSON.stringify(item))
      while (lines.length > 1 && Buffer.byteLength(lines.join('\n')) > MAX_FILE) lines.shift()
      writeFileSync(`${this.file}.novo`, lines.join('\n'), { mode: 0o600 })
      renameSync(`${this.file}.novo`, this.file)
    } catch {
      // Sem disco ou com o banco fechado, o erro só não fica anotado.
    }
  }

  /** Sem o código, só ficam as palavras do sistema, e a mensagem sai mais coberta. */
  private code(): string {
    try {
      return readFileSync(this.options.code, 'utf8')
    } catch {
      return ''
    }
  }
}
