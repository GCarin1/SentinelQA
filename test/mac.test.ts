import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ Menu: {} }))
const { completePath, joinPath } = await import('../src/main/mac')
const path = process.env['PATH']!

const program = (folder: string, name: string, body: string) => {
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, name), `#!/bin/bash\n${body}\n`)
  chmodSync(join(folder, name), 0o755)
  return join(folder, name)
}

describe('o PATH de quem abre pelo Finder', () => {
  afterEach(() => void (process.env['PATH'] = path))

  it('junta sem repetir e sem trocar a ordem', () => {
    expect(joinPath('/usr/bin:/bin', ['/opt/homebrew/bin', '/bin', ''])).toBe('/usr/bin:/bin:/opt/homebrew/bin')
  })
  it('traz as pastas do shell, mesmo com texto escrito na abertura dele', async () => {
    process.env['PATH'] = '/usr/bin:/bin'
    const shell = program(mkdtempSync(join(tmpdir(), 'shell-')), 'zsh', 'echo "Bem-vindo"; PATH="$PATH:/Users/ana/.nvm/bin"; eval "$2"; echo tchau')
    await completePath(shell)
    expect(process.env['PATH']).toMatch(/^\/usr\/bin:\/bin:\/opt\/homebrew\/bin:\/usr\/local\/bin:.*:\/Users\/ana\/\.nvm\/bin$/)
  })
  it('um shell que não abre não impede as pastas conhecidas', async () => {
    process.env['PATH'] = '/usr/bin'
    await completePath('/nao/existe')
    expect(process.env['PATH']).toContain('/opt/homebrew/bin')
  })
})

// O Mac de verdade confere o mesmo comando depois de publicar (scripts/check-terminal.sh).
describe.skipIf(process.platform !== 'linux')('o comando de instalação', () => {
  const VERSIONS = ['0.2.0-beta.9', '0.2.0-beta.10', '0.1.0', '0.2.0-beta.3']

  function install(env: Record<string, string> = {}, tools: Record<string, string> = {}) {
    const root = mkdtempSync(join(tmpdir(), 'instala-'))
    const bin = join(root, 'bin')
    writeFileSync(join(root, 'lista.json'), VERSIONS.map((version) => `    "tag_name": "v${version}",\n`).join(''))
    const fakes: Record<string, string> = {
      uname: 'echo Darwin',
      sw_vers: 'echo 15.6',
      sysctl: 'echo 1',
      ps: 'echo /Applications/SentinelQA.app/Contents/MacOS/SentinelQA /x/ponte.js /x/acesso.json',
      codesign: 'exit 0',
      shasum: `echo "${'c'.repeat(64)}  x"`,
      open: `echo "$1" > '${root}/aberto'`,
      // Extrai um aplicativo pronto, ou copia para o destino.
      ditto: 'if [ "$1" = -x ]; then mkdir -p "$4/SentinelQA.app"; else mkdir -p "$2"; fi',
      curl: `out=; for a in "$@"; do last=$a; [ "$prev" = -o ] && out=$a; prev=$a; done
case "$last" in
  *api.github.com*) cat '${root}/lista.json' ;;
  */releases/latest) printf 'https://github.com/GCarin1/SentinelQA/releases/tag/v0.1.0' ;;
  *SHA256SUMS.txt) v=\${last%/*}; v=\${v##*/v}; [ "$v" = 0.1.0 ] || echo "${'c'.repeat(64)}  SentinelQA-$v-mac-arm64.zip" > "$out"; [ -e "$out" ] || : > "$out" ;;
  *) echo "$last" >> '${root}/baixados'; : > "$out" ;;
esac`,
      ...tools,
    }
    for (const [name, body] of Object.entries(fakes)) program(bin, name, body)
    try {
      const output = execFileSync('bash', { input: readFileSync(resolve('scripts/install.sh')), env: { HOME: root, PATH: `${bin}:/usr/bin:/bin`, ...env }, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })
      return { root, output, failed: false }
    } catch (error) {
      return { root, output: String((error as { stderr: string }).stderr), failed: true }
    }
  }

  it('escolhe a beta mais nova pelo número e abre no fim', () => {
    const { root, output, failed } = install({ SENTINELQA_CHANNEL: 'beta' })
    expect(output).toContain('SentinelQA 0.2.0-beta.10 instalado')
    expect(failed).toBe(false)
    expect(readFileSync(join(root, 'baixados'), 'utf8')).toBe('https://github.com/GCarin1/SentinelQA/releases/download/v0.2.0-beta.10/SentinelQA-0.2.0-beta.10-mac-arm64.zip\n')
    expect(readFileSync(join(root, 'aberto'), 'utf8')).toContain('Applications/SentinelQA.app')
  })
  it('diz quando a versão não tem pacote para o Mac', () => {
    expect(install()).toMatchObject({ failed: true, output: expect.stringContaining('não tem instalador para o Mac') })
  })
  it('recusa um download adulterado antes de instalar', () => {
    const { root, output, failed } = install({ SENTINELQA_CHANNEL: 'beta' }, { shasum: 'echo "0000  x"' })
    expect(failed).toBe(true)
    expect(output).toContain('SHA256 do download não confere')
    expect(existsSync(join(root, 'aberto'))).toBe(false)
  })
  it('se a cópia falhar, a versão instalada continua', () => {
    const { root } = install({ SENTINELQA_CHANNEL: 'beta' })
    const app = join(root, 'Applications', 'SentinelQA.app')
    writeFileSync(join(app, 'instalada'), '')
    const ditto = 'if [ "$1" = -x ]; then mkdir -p "$4/SentinelQA.app"; else mkdir -p "$2"; exit 1; fi'
    expect(install({ SENTINELQA_CHANNEL: 'beta', HOME: root }, { ditto }).failed).toBe(true)
    expect(existsSync(join(app, 'instalada'))).toBe(true)
    expect(existsSync(join(root, 'Applications', '.SentinelQA.novo'))).toBe(false)
  })
  it.each([
    ['fora do Mac', { uname: 'echo Linux' }, 'install.ps1'],
    ['em um macOS antigo', { sw_vers: 'echo 12.7.6' }, 'macOS 13'],
    ['com o aplicativo aberto', { ps: 'echo /Applications/SentinelQA.app/Contents/MacOS/SentinelQA' }, 'está aberto'],
  ])('para %s', (_, tools, text) => {
    expect(install({ SENTINELQA_CHANNEL: 'beta' }, tools)).toMatchObject({ failed: true, output: expect.stringContaining(text) })
  })
})
