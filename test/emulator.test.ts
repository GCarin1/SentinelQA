import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { Emulator } from '../src/main/android/emulator'
import { extractPackage, type Package } from '../src/main/android/package'

const never = new AbortController().signal
const accel = (code: number) => strToU8(`#!/usr/bin/env node\nprocess.exit(${code})`)
const image = randomBytes(400_000)
const system = zipSync({ 'x86_64/system.img': image, 'x86_64/data/local.prop': strToU8('a=1'), '../fora.txt': strToU8('x'), 'x86_64/../../fora.txt': strToU8('x') })
const programs = { boa: zipSync({ 'emulator/emulator': accel(0) }), sem: zipSync({ 'emulator/emulator': accel(1) }) }

let server: Server
let files: Record<string, Uint8Array>
let asked: { url: string; range?: string }[]
/** Corta a resposta depois de tantos bytes. */
let cut = 0
beforeEach(async () => {
  asked = []
  cut = 0
  server = createServer((request, response) => {
    const { range } = request.headers
    asked.push({ url: request.url!, range })
    const from = Number(/\d+/.exec(range ?? '')?.[0] ?? 0)
    const body = Buffer.from(files[request.url!]!).subarray(from)
    response.writeHead(range ? 206 : 200, { 'content-length': body.length })
    if (!cut || cut >= body.length) return void response.end(body)
    response.write(body.subarray(0, cut), () => setTimeout(() => response.destroy(), 50))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
})
afterEach(() => void server.close())

const pack = (url: string, data: Uint8Array): Package => ({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}${url}`, size: data.length, sha256: createHash('sha256').update(data).digest('hex') })
function create(program: Uint8Array, room = 0) {
  files = { '/programa': program, '/sistema': system }
  const folder = join(mkdtempSync(join(tmpdir(), 'sentinel-emulador-')), 'emulador')
  const steps: string[] = []
  const options = { folder, request: fetch, adb: () => null, room, packages: { program: pack('/programa', program), system: pack('/sistema', system) }, onState: ({ step }: { step: string }) => void (steps.at(-1) !== step && steps.push(step)) }
  return { folder, steps, options, emulator: new Emulator(options) }
}

it('baixa, confere e instala só os arquivos esperados', async () => {
  const { folder, steps, options, emulator } = create(programs.boa)
  await emulator.install()
  expect(steps).toEqual(['baixando', 'instalando', 'baixando', 'instalando', 'desligado'])
  expect(readFileSync(join(folder, 'system-images/android-33/google_apis/x86_64/system.img')).equals(image)).toBe(true)
  expect(existsSync(join(folder, '..', 'fora.txt')) || existsSync(join(folder, 'fora.txt')) || existsSync(join(folder, 'system-images/fora.txt'))).toBe(false)
  expect(readdirSync(folder).filter((name) => name.endsWith('.zip'))).toEqual([])
  expect(new Emulator(options).state.step).toBe('desligado')
  await emulator.remove()
  expect(existsSync(folder)).toBe(false)
  expect(emulator.state.step).toBe('ausente')
})

it('continua o download de onde parou', async () => {
  const { options, emulator } = create(programs.boa)
  cut = 150_000
  await expect(emulator.install()).rejects.toThrow('continua de onde parou')
  expect(emulator.state.step).toBe('ausente')
  cut = 0
  asked = []
  const again = new Emulator(options)
  await again.install()
  expect(again.state.step).toBe('desligado')
  expect(asked).toHaveLength(1)
  expect(asked[0]).toMatchObject({ url: '/sistema', range: 'bytes=150000-' })
})

it('descarta um arquivo trocado e não o executa', async () => {
  const { folder, options, emulator } = create(programs.boa)
  files['/programa'] = Uint8Array.from(programs.boa).fill(7)
  await expect(emulator.install()).rejects.toThrow('não é o oficial')
  expect(readdirSync(folder)).toEqual([])
  expect(new Emulator(options).state.step).toBe('ausente')
})

it('sem virtualização, avisa antes de baixar o arquivo maior', async () => {
  const { emulator } = create(programs.sem)
  await emulator.install()
  expect(emulator.state).toMatchObject({ step: 'ausente', virtualization: true })
  expect(asked.map(({ url }) => url)).toEqual(['/programa'])
})

it('sem espaço em disco, não começa', async () => {
  const { emulator } = create(programs.boa, Number.MAX_SAFE_INTEGER)
  await expect(emulator.install()).rejects.toThrow(/precisa de \d+ GB livres/)
  expect(asked).toEqual([])
})

it('interromper não é um erro', async () => {
  const { emulator } = create(programs.boa)
  const work = emulator.install()
  emulator.cancel()
  await work
  expect(emulator.state).toMatchObject({ step: 'ausente', problem: null })
})

it('lê pacotes com campos de 64 bits, usados em arquivos de mais de 4 GB', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'sentinel-zip-'))
  const data = Buffer.from('conteudo')
  const name = Buffer.from('x86_64/system.img')
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(name.length, 26)
  const extra = Buffer.alloc(28)
  extra.writeUInt16LE(1, 0)
  extra.writeUInt16LE(24, 2)
  extra.writeBigUInt64LE(BigInt(data.length), 4)
  extra.writeBigUInt64LE(BigInt(data.length), 12)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0)
  for (const at of [20, 24, 42]) central.writeUInt32LE(0xffffffff, at)
  central.writeUInt16LE(name.length, 28)
  central.writeUInt16LE(extra.length, 30)
  const body = Buffer.concat([local, name, data])
  const index = Buffer.concat([central, name, extra])
  const wide = Buffer.alloc(56)
  wide.writeUInt32LE(0x06064b50, 0)
  wide.writeBigUInt64LE(1n, 32)
  wide.writeBigUInt64LE(BigInt(index.length), 40)
  wide.writeBigUInt64LE(BigInt(body.length), 48)
  const locator = Buffer.alloc(20)
  locator.writeUInt32LE(0x07064b50, 0)
  locator.writeBigUInt64LE(BigInt(body.length + index.length), 8)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0xffff, 10)
  end.writeUInt32LE(0xffffffff, 12)
  end.writeUInt32LE(0xffffffff, 16)
  writeFileSync(join(folder, 'a.zip'), Buffer.concat([body, index, wide, locator, end]))
  await extractPackage(join(folder, 'a.zip'), 'x86_64', join(folder, 'saida'), () => {}, never)
  expect(readFileSync(join(folder, 'saida', 'system.img'), 'utf8')).toBe('conteudo')
})

it('ao desligar, uma busca atrasada que ainda o vê não o dá como ligado', async () => {
  // Fica aberto até o arquivo `fim` aparecer.
  const stays = strToU8(`#!/usr/bin/env node\nif (process.argv.includes('-accel-check')) process.exit(0)\nsetInterval(() => require('node:fs').existsSync(__dirname + '/fim') && process.exit(0), 20)`)
  const { emulator, folder } = create(zipSync({ 'emulator/emulator': stays }))
  await emulator.install()
  let answer = (_text: string) => {}
  const adb = {
    devices: async () => [],
    run: (args: string[]) => (args.includes('kill') ? new Promise<string>((resolve) => (answer = resolve)) : Promise.resolve('1\n')),
  }
  Object.assign(emulator, { options: { ...(emulator as any).options, adb: () => adb } })
  await emulator.turnOn()
  expect(emulator.state.step).toBe('ligado')
  const off = emulator.turnOff()
  await expect.poll(() => String(answer).includes('native')).toBe(true)
  // O programa fecha antes de o comando responder.
  writeFileSync(join(folder, 'emulator', 'fim'), '')
  await expect.poll(() => emulator.state.step).toBe('desligado')
  emulator.adopt()
  expect(emulator.state.step).toBe('desligado')
  answer('')
  await off
  expect(emulator.state.step).toBe('desligado')
})

it('um emulador de outra vez que foi fechado por fora volta a ser oferecido', async () => {
  const { emulator } = create(programs.boa)
  await emulator.install()
  emulator.adopt()
  expect(emulator.state.step).toBe('ligado')
  emulator.gone()
  expect(emulator.state.step).toBe('desligado')
})

/** Um emulador que só fecha à força, com um adb que o vê ligado. */
async function stubborn(options: object = {}) {
  const stays = strToU8(`#!/usr/bin/env node\nif (process.argv.includes('-accel-check')) process.exit(0)\nsetInterval(() => {}, 1000)`)
  const made = create(zipSync({ 'emulator/emulator': stays }))
  await made.emulator.install()
  const adb = { devices: async () => [], run: (args: string[]) => (args.includes('kill') ? Promise.reject(new Error('recusado')) : Promise.resolve('1\n')) }
  Object.assign(made.emulator, { options: { ...(made.emulator as any).options, adb: () => adb, ...options } })
  return made
}

it('o que não atende ao pedido de desligar é encerrado, e pode ser ligado de novo', async () => {
  const { emulator } = await stubborn({ patience: 100 })
  await emulator.turnOn()
  const { pid } = (emulator as any).running as { pid: number }
  await emulator.turnOff()
  expect(emulator.state.step).toBe('desligado')
  expect(() => process.kill(pid, 0)).toThrow()
  await expect(emulator.turnOn()).resolves.toBe(true)
  await emulator.turnOff()
})

it('com a pasta bloqueada, diz o motivo e volta a oferecer, em vez de ficar ligando', async () => {
  const { emulator, folder } = await stubborn()
  writeFileSync(join(folder, 'avd'), 'um arquivo no lugar da pasta')
  await expect(emulator.turnOn()).rejects.toThrow()
  expect(emulator.state.step).toBe('desligado')
})
