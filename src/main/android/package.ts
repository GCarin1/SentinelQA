import { createHash } from 'node:crypto'
import { setMaxListeners } from 'node:events'
import { createReadStream, createWriteStream, existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { open, type FileHandle } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Readable, Transform, Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createInflateRaw } from 'node:zlib'

export type Request = (url: string, init?: RequestInit) => Promise<Response>

export interface Package {
  url: string
  sha256: string
  size: number
}

const FAILED = 'O download parou. Confira a internet e tente de novo: ele continua de onde parou.'
/** Tempo sem chegar nada até desistir. */
const SILENCE = 60_000

/** Baixa um pacote grande direto para o disco. Se cair, a próxima tentativa continua do ponto em que parou. */
export async function downloadPackage(request: Request, source: Package, file: string, onBytes: (received: number) => void, signal: AbortSignal): Promise<void> {
  mkdirSync(dirname(file), { recursive: true })
  let have = existsSync(file) ? statSync(file).size : 0
  if (have > source.size) {
    rmSync(file)
    have = 0
  }
  if (have < source.size) {
    const quiet = new AbortController()
    const stop = AbortSignal.any([signal, quiet.signal])
    let timer = setTimeout(() => quiet.abort(), SILENCE)
    try {
      const response = await request(source.url, { signal: stop, ...(have && { headers: { Range: `bytes=${have}-` } }) })
      if (!response.ok || !response.body) throw new Error()
      // Um servidor no caminho pode ignorar o pedido de continuar e mandar tudo de novo.
      if (response.status !== 206) have = 0
      const count = new Transform({
        transform(part: Buffer, _, done) {
          clearTimeout(timer)
          timer = setTimeout(() => quiet.abort(), SILENCE)
          onBytes((have += part.length))
          done(null, part)
        },
      })
      await pipeline(Readable.fromWeb(response.body as never), count, createWriteStream(file, { flags: have ? 'a' : 'w' }), { signal: stop })
    } catch (error) {
      if (signal.aborted) throw signal.reason
      if ((error as NodeJS.ErrnoException).code === 'ENOSPC') throw new Error('Acabou o espaço em disco durante o download.')
      throw new Error(FAILED)
    } finally {
      clearTimeout(timer)
    }
  }
  if (statSync(file).size < source.size) throw new Error(FAILED)
  const hash = createHash('sha256')
  await pipeline(createReadStream(file, { highWaterMark: 1024 * 1024 }), hash, { signal })
  if (hash.digest('hex') !== source.sha256) {
    rmSync(file)
    throw new Error('O arquivo baixado não é o oficial do Google e foi descartado. A rede pode estar trocando downloads.')
  }
}

interface Entry {
  name: string
  method: number
  packed: number
  size: number
  at: number
}

async function read(file: FileHandle, at: number, length: number): Promise<Buffer> {
  const buffer = Buffer.alloc(length)
  const { bytesRead } = await file.read(buffer, 0, length, at)
  if (bytesRead !== length) throw new Error('O pacote baixado está incompleto.')
  return buffer
}

/** O índice de um ZIP, também quando ele guarda arquivos de mais de 4 GB (ZIP64). */
async function entries(file: FileHandle): Promise<Entry[]> {
  const { size } = await file.stat()
  const tail = await read(file, Math.max(0, size - 65_557), Math.min(size, 65_557))
  const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]))
  if (end < 0) throw new Error('O pacote baixado não pôde ser lido.')
  let count = tail.readUInt16LE(end + 10)
  let length = tail.readUInt32LE(end + 12)
  let start = tail.readUInt32LE(end + 16)
  if (count === 0xffff || length === 0xffffffff || start === 0xffffffff) {
    const locator = tail.subarray(end - 20, end)
    const wide = await read(file, Number(locator.readBigUInt64LE(8)), 56)
    count = Number(wide.readBigUInt64LE(32))
    length = Number(wide.readBigUInt64LE(40))
    start = Number(wide.readBigUInt64LE(48))
  }
  const index = await read(file, start, length)
  const found: Entry[] = []
  for (let at = 0; found.length < count; ) {
    const [nameSize, extraSize, noteSize] = [index.readUInt16LE(at + 28), index.readUInt16LE(at + 30), index.readUInt16LE(at + 32)]
    const entry: Entry = {
      name: index.toString('utf8', at + 46, at + 46 + nameSize),
      method: index.readUInt16LE(at + 10),
      packed: index.readUInt32LE(at + 20),
      size: index.readUInt32LE(at + 24),
      at: index.readUInt32LE(at + 42),
    }
    const extras = index.subarray(at + 46 + nameSize, at + 46 + nameSize + extraSize)
    for (let extra = 0; extra + 4 <= extras.length; extra += 4 + extras.readUInt16LE(extra + 2)) {
      if (extras.readUInt16LE(extra) !== 1) continue
      let field = extra + 4
      // Só os campos que não couberam em 32 bits estão aqui, nesta ordem.
      for (const key of ['size', 'packed', 'at'] as const) {
        if (entry[key] !== 0xffffffff) continue
        entry[key] = Number(extras.readBigUInt64LE(field))
        field += 8
      }
    }
    found.push(entry)
    at += 46 + nameSize + extraSize + noteSize
  }
  return found
}

/** Extrai a pasta `root` do pacote, arquivo por arquivo, sem carregar nada inteiro na memória. */
export async function extractPackage(zip: string, root: string, target: string, onBytes: (written: number, total: number) => void, signal: AbortSignal): Promise<void> {
  const file = await open(zip, 'r')
  // Cada arquivo extraído escuta o fechamento do pacote, e são centenas.
  setMaxListeners(0, file as never)
  try {
    const all = (await entries(file)).filter(({ name }) => !name.endsWith('/'))
    const total = all.reduce((sum, { size }) => sum + size, 0)
    let written = 0
    for (const { name, method, packed, size, at } of all) {
      // Nenhum caminho do pacote escolhe onde gravar.
      const parts = name.split('/')
      if (parts.shift() !== root || parts.some((part) => !part || part === '..' || part === '.' || /[\\:]/.test(part))) continue
      const path = join(target, ...parts)
      mkdirSync(dirname(path), { recursive: true })
      const head = await read(file, at, 30)
      const start = at + 30 + head.readUInt16LE(26) + head.readUInt16LE(28)
      const before = written
      const count = new Transform({
        transform(part: Buffer, _, done) {
          onBytes((written += part.length), total)
          done(null, part)
        },
      })
      const source = packed ? file.createReadStream({ start, end: start + packed - 1, autoClose: false, highWaterMark: 1024 * 1024 }) : Readable.from([])
      const sink: Writable = createWriteStream(path, { mode: 0o755 })
      await (method === 0 ? pipeline(source, count, sink, { signal }) : pipeline(source, createInflateRaw(), count, sink, { signal }))
      if (written - before !== size) throw new Error('O pacote baixado está incompleto.')
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOSPC') throw new Error('Acabou o espaço em disco durante a instalação.')
    throw error
  } finally {
    await file.close()
  }
}
