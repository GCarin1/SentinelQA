import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { macFailure, MacUpdate } from '../src/main/mac-update'
import { macPackage } from '../src/shared/version'

// No Mac, a máquina da release roda isto com as ferramentas de verdade. Nos outros sistemas, só a abertura do pacote é simulada.
const mac = process.platform === 'darwin'
let root: string
let installed: string
let opened: string
const path = process.env['PATH']!
const versionOf = (app: string) => /String<\/key><string>([^<]+)/.exec(readFileSync(join(app, 'Contents', 'Info.plist'), 'utf8'))?.[1]

function appOf(folder: string, version: string): string {
  const app = join(folder, 'SentinelQA.app')
  mkdirSync(join(app, 'Contents', 'MacOS'), { recursive: true })
  const plist = `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleExecutable</key><string>SentinelQA</string><key>CFBundleIdentifier</key><string>com.gcarin1.sentinelqa</string><key>CFBundleShortVersionString</key><string>${version}</string></dict></plist>`
  writeFileSync(join(app, 'Contents', 'Info.plist'), plist)
  if (mac) cpSync('/bin/echo', join(app, 'Contents', 'MacOS', 'SentinelQA'))
  else writeFileSync(join(app, 'Contents', 'MacOS', 'SentinelQA'), '')
  if (mac) execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', app])
  return app
}

/** O que a release publica: o pacote e o SHA256 dele. */
function publish(version: string, sum?: string) {
  const source = appOf(mkdtempSync(join(tmpdir(), 'nova-')), version)
  const zip = join(root, 'pacote.zip')
  if (mac) execFileSync('/usr/bin/ditto', ['-c', '-k', '--keepParent', source, zip])
  else writeFileSync(zip, 'pacote')
  const data = readFileSync(zip)
  const name = macPackage('9.9.9', 'arm64')
  const files: Record<string, Buffer | string> = {
    [name]: data,
    'SHA256SUMS.txt': `${'a'.repeat(64)}  SentinelQA-Setup-9.9.9.exe\n${sum ?? createHash('sha256').update(data).digest('hex')}  ${name}\n`,
  }
  const update = (exe = join(installed, 'Contents', 'MacOS', 'SentinelQA')) =>
    new MacUpdate({
      exe,
      folder: join(root, 'atualizacao'),
      arch: 'arm64',
      base: 'https://exemplo.com',
      request: async (url) => {
        const file = files[url.replace('https://exemplo.com/v9.9.9/', '')]
        return file === undefined ? new Response('', { status: 404 }) : new Response(file as BodyInit, { headers: { 'content-length': String(file.length) } })
      },
      ...(!mac && {
        unpack: async (_zip: string, folder: string) => {
          cpSync(source, join(folder, 'SentinelQA.app'), { recursive: true })
          return join(folder, 'SentinelQA.app')
        },
      }),
    })
  return { update, files, name }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'mac-'))
  mkdirSync(join(root, 'Aplicativos da equipe'))
  installed = appOf(join(root, 'Aplicativos da equipe'), '1.0.0')
  // O comando open do Mac abriria o aplicativo: aqui ele só anota.
  opened = join(root, 'aberto.txt')
  mkdirSync(join(root, 'bin'))
  writeFileSync(join(root, 'bin', 'open'), `#!/bin/sh\necho "$1" > '${opened}'\n`)
  chmodSync(join(root, 'bin', 'open'), 0o755)
  process.env['PATH'] = join(root, 'bin') + delimiter + path
})
afterEach(() => void (process.env['PATH'] = path))

it('troca o aplicativo só depois de ele fechar, e o abre', async () => {
  const update = publish('9.9.9').update()
  const seen: number[] = []
  await update.download('9.9.9', (percent) => void seen.push(percent))
  expect(seen.at(-1)).toBe(99)
  const running = spawn('sleep', ['1.5'])
  update.apply(true, running.pid)
  await new Promise((done) => setTimeout(done, 700))
  expect(versionOf(installed)).toBe('1.0.0')
  await vi.waitFor(() => expect(readFileSync(opened, 'utf8').trim()).toBe(installed), 10_000)
  expect(versionOf(installed)).toBe('9.9.9')
  expect(existsSync(`${installed}.anterior`)).toBe(false)
  expect(existsSync(macFailure(join(root, 'atualizacao')))).toBe(false)
  if (mac) execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', installed])
}, 20_000)

it('ao fechar sem pedir para reiniciar, troca e não abre', async () => {
  const update = publish('9.9.9').update()
  await update.download('9.9.9', () => {})
  update.apply(false, 2 ** 22 + 5)
  await vi.waitFor(() => expect(versionOf(installed)).toBe('9.9.9'), 10_000)
  await new Promise((done) => setTimeout(done, 300))
  expect(existsSync(opened)).toBe(false)
}, 20_000)

it('se a versão nova sumir antes da troca, a anterior volta', async () => {
  const update = publish('9.9.9').update()
  await update.download('9.9.9', () => {})
  execFileSync('rm', ['-rf', join(root, 'atualizacao')])
  update.apply(true, 2 ** 22 + 5)
  await vi.waitFor(() => expect(existsSync(opened)).toBe(true), 10_000)
  expect(versionOf(installed)).toBe('1.0.0')
  // A próxima abertura avisa.
  expect(existsSync(macFailure(join(root, 'atualizacao')))).toBe(true)
}, 20_000)

it('recusa um download que não confere, sem mexer no instalado', async () => {
  const update = publish('9.9.9', 'b'.repeat(64)).update()
  await expect(update.download('9.9.9', () => {})).rejects.toThrow('SHA256 do download não confere')
  update.apply(true)
  await new Promise((done) => setTimeout(done, 500))
  expect(versionOf(installed)).toBe('1.0.0')
})

it.runIf(mac)('recusa um pacote com outra versão dentro', async () => {
  await expect(publish('8.0.0').update().download('9.9.9', () => {})).rejects.toThrow('outra versão')
})

it('uma release sem o pacote do Mac não serve', async () => {
  const { update, files, name } = publish('9.9.9')
  files['SHA256SUMS.txt'] = `${'a'.repeat(64)}  SentinelQA-Setup-9.9.9.exe\n`
  await expect(update().download('9.9.9', () => {})).rejects.toThrow('não está completa')
  delete files['SHA256SUMS.txt']
  delete files[name]
  await expect(update().download('9.9.9', () => {})).rejects.toThrow('404')
})

it.each(['/Volumes/SentinelQA 1.0.0/SentinelQA.app', '/private/var/folders/x/AppTranslocation/y/d/SentinelQA.app'])('aberto em %s, pede para ir para Aplicativos', async (app) => {
  await expect(publish('9.9.9').update(`${app}/Contents/MacOS/SentinelQA`).download('9.9.9', () => {})).rejects.toThrow('pasta Aplicativos')
})
