import { readFileSync, statSync } from 'node:fs'
import { unzipSync } from 'fflate'

const MAX_APK = 1024 * 1024 * 1024
const NOT_APK = 'Este arquivo não é um APK que o SentinelQA consiga ler. Peça ao time o arquivo .apk, e não .aab ou .xapk.'

/** Nome do pacote, que o Android guarda em um XML binário dentro do APK. */
export function apkPackage(path: string): string {
  if (!/\.apk$/i.test(path)) throw new Error(NOT_APK)
  if (statSync(path).size > MAX_APK) throw new Error('Este APK passa de 1 GB, o limite para instalar por aqui.')
  let xml: Uint8Array | undefined
  try {
    xml = unzipSync(readFileSync(path), { filter: ({ name }) => name === 'AndroidManifest.xml' })['AndroidManifest.xml']
  } catch {
    throw new Error(NOT_APK)
  }
  const name = xml && packageOf(Buffer.from(xml))
  if (!name) throw new Error(NOT_APK)
  return name
}

export function packageOf(xml: Buffer): string | null {
  try {
    const strings: string[] = []
    for (let at = 8; at + 8 <= xml.length; ) {
      const type = xml.readUInt16LE(at)
      const size = xml.readUInt32LE(at + 4)
      if (type === 0x0001) strings.push(...readStrings(xml.subarray(at, at + size)))
      if (type === 0x0102 && strings[xml.readUInt32LE(at + 20)] === 'manifest') {
        const first = at + 16 + xml.readUInt16LE(at + 24)
        for (let index = 0; index < xml.readUInt16LE(at + 28); index++) {
          const attribute = first + index * xml.readUInt16LE(at + 26)
          const value = strings[xml.readUInt32LE(attribute + 8)] ?? ''
          if (strings[xml.readUInt32LE(attribute + 4)] === 'package') return isPackage(value) ? value : null
        }
        return null
      }
      if (size < 8) return null
      at += size
    }
  } catch {
    // Arquivo cortado ou em outro formato.
  }
  return null
}

function readStrings(chunk: Buffer): string[] {
  const utf8 = (chunk.readUInt32LE(16) & 0x100) !== 0
  const start = chunk.readUInt32LE(20)
  return Array.from({ length: Math.min(chunk.readUInt32LE(8), 100_000) }, (_, index) => {
    let at = start + chunk.readUInt32LE(28 + index * 4)
    if (utf8) {
      // Dois tamanhos: em letras e em bytes. Cada um ocupa um ou dois bytes.
      at += chunk[at]! & 0x80 ? 2 : 1
      const long = chunk[at]! & 0x80
      const length = long ? ((chunk[at]! & 0x7f) << 8) | chunk[at + 1]! : chunk[at]!
      at += long ? 2 : 1
      return chunk.toString('utf8', at, at + length)
    }
    const length = chunk.readUInt16LE(at)
    return chunk.toString('utf16le', at + 2, at + 2 + length * 2)
  })
}

/** O nome entra em comandos do celular: só passa o que o Android aceita como pacote. */
export const isPackage = (name: string) => /^[A-Za-z][\w]*(\.[A-Za-z][\w]*)+$/.test(name)
