import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileStart, isFileName, type TestFile } from '../../shared/test-file'

const made = new Set<string>()
// O navegador só lê o arquivo quando a página o envia, então ele fica até o aplicativo fechar.
process.once('exit', () => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })))

/** Grava o arquivo do passo em uma pasta só dele e devolve o caminho. */
export function writeTestFile(file: TestFile): string {
  if (!isFileName(file.name)) throw new Error(`O arquivo não pode se chamar ${file.name || 'vazio'}.`)
  const start = fileStart(file)
  const content = 'base64' in start ? Buffer.from(start.base64, 'base64') : Buffer.from(start.text)
  const dir = mkdtempSync(join(tmpdir(), 'sentinelqa-envio-'))
  made.add(dir)
  const path = join(dir, file.name)
  writeFileSync(path, Buffer.concat([content, Buffer.alloc(Math.max(0, Math.round(file.size * 1024) - content.length), ' ')]))
  return path
}
