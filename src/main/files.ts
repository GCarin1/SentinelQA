import { renameSync, writeFileSync } from 'node:fs'

/** Troca o arquivo de uma vez: uma queda no meio deixa o anterior inteiro. */
export function replaceFile(file: string, data: string | Uint8Array, mode?: number): void {
  const next = `${file}.nova`
  writeFileSync(next, data, { mode })
  renameSync(next, file)
}
