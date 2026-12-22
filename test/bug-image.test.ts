import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { pngUrl } from '../src/main/png'
import { Store } from '../src/main/store'
import type { Evidence } from '../src/shared/types'

function png(width: number, height: number, gray: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const size = Buffer.alloc(4)
    size.writeUInt32BE(data.length)
    const sum = Buffer.alloc(4)
    sum.writeUInt32BE(crc32(body))
    return Buffer.concat([size, body, sum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  const rows = Buffer.concat(Array.from({ length: height }, () => Buffer.from([0, ...Array(width).fill(gray)])))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

const startedAt = '2026-12-22T12:00:00.000Z'
const evidence: Evidence = {
  pageUrl: 'https://a.test/', pageTitle: 'A', viewport: { width: 8, height: 4 }, userAgent: 'x', capturedAt: startedAt, element: null, request: null, consoleErrors: [],
}
const before = png(8, 4, 200)
const after = png(8, 4, 0)
let dir: string
let store: Store

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'imagem-'))
  store = new Store(dir)
  store.addBug({ evidence, images: [{ name: 'pagina.png', label: 'Página', dataUrl: pngUrl(before) }] }, { title: 'T', description: '', severity: 'baixa' })
})
afterEach(() => store.close())

it('troca a captura do bug e não deixa a anterior em nenhum arquivo', () => {
  store.replaceImage(1, 'pagina.png', pngUrl(after))
  expect(store.image(1, 'pagina.png')).toEqual(after)
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((item) => item.isFile())
  expect(files.some(({ name }) => name.endsWith('.nova'))).toBe(false)
  for (const { parentPath, name } of files) expect(readFileSync(join(parentPath, name)).includes(before), name).toBe(false)
})

it('recusa outro formato, outro tamanho e uma imagem que o bug não tem', () => {
  expect(() => store.replaceImage(1, 'pagina.png', pngUrl(png(9, 4, 0)))).toThrow('mesmo tamanho')
  expect(() => store.replaceImage(1, 'pagina.png', `data:image/jpeg;base64,${after.toString('base64')}`)).toThrow('PNG válido')
  expect(() => store.replaceImage(1, 'pagina.png', pngUrl(Buffer.from('texto qualquer que não é imagem, longo o bastante para passar')))).toThrow('PNG válido')
  expect(() => store.replaceImage(1, '../../sentinelqa.db', pngUrl(after))).toThrow('não encontrada')
  expect(store.image(1, 'pagina.png')).toEqual(before)
})

it('cobre também a tela guardada no teste, só quando é a da mesma execução', () => {
  const run = { startedAt, durationMs: 1, ok: false, failedStep: 0, message: 'x', browser: 'chrome' as const, environment: '' }
  const { id } = store.addTest({ feature: 'F', name: 'N', viewport: null, steps: [{ action: 'abrir', url: 'https://a.test' }] })
  store.updateTest(id, { lastRun: run }, Buffer.from('descoberta'))
  const from = (capturedAt: string): Evidence => ({ ...evidence, capturedAt, test: { id, name: 'N', feature: 'F', steps: [], message: 'x', environment: '', example: null } })
  store.coverFailure(from('2026-12-21T12:00:00.000Z'), 'falha.png', () => Buffer.from('coberta'))
  store.coverFailure(from(startedAt), 'outra.png', () => Buffer.from('coberta'))
  store.coverFailure(evidence, 'falha.png', () => Buffer.from('coberta'))
  expect(store.failureImage(id)?.toString()).toBe('descoberta')
  store.coverFailure(from(startedAt), 'falha.png', (jpeg) => Buffer.from(jpeg.toString().replace('des', '')))
  expect(store.failureImage(id)?.toString()).toBe('coberta')
})
