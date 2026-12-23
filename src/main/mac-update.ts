import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { accessSync, constants, createWriteStream, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import { macPackage } from '../shared/version'

const run = promisify(execFile)

/** Abre o pacote baixado e devolve o aplicativo, conferido. */
async function unpack(zip: string, folder: string, version: string): Promise<string> {
  await run('/usr/bin/ditto', ['-x', '-k', zip, folder])
  const app = join(folder, 'SentinelQA.app')
  const { stdout } = await run('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', join(app, 'Contents', 'Info.plist')])
  if (stdout.trim() !== version) throw new Error('o pacote baixado é de outra versão.')
  await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', app])
  return app
}

/**
 * Espera o aplicativo fechar e troca a pasta dele. Se a troca falhar, a versão anterior volta.
 * Argumentos: processo, aplicativo instalado, aplicativo novo, o arquivo que marca uma falha, e um texto quando é para abrir no fim.
 */
const SWAP = `
n=0
while kill -0 "$1" 2>/dev/null; do
  n=$((n+1)); [ "$n" -gt 300 ] && { : > "$4"; exit 1; }
  sleep 0.2
done
old="$2.anterior"
rm -rf "$old"
if [ ! -e "$old" ] && mv "$2" "$old"; then
  if mv "$3" "$2"; then rm -rf "$old"; else : > "$4"; rm -rf "$2"; mv "$old" "$2"; fi
else
  : > "$4"
fi
[ -n "$5" ] && open "$2"
exit 0
`

/** Existe quando a última troca falhou. Fica fora da pasta do download, que é apagada. */
export const macFailure = (folder: string) => `${folder}-falhou`

interface Options {
  /** O executável em uso, dentro do SentinelQA.app. */
  exe: string
  /** Pasta só para o download. */
  folder: string
  arch: string
  base: string
  request: (url: string) => Promise<Response>
  unpack?: typeof unpack
}

/**
 * Atualização no Mac. O mecanismo do sistema só aceita aplicativos com a assinatura paga da Apple,
 * então o SentinelQA confere o SHA256 publicado e troca a própria pasta depois de fechar.
 */
export class MacUpdate {
  private ready: string | null = null

  constructor(private options: Options) {}

  /** A pasta SentinelQA.app instalada, quando esta conta pode trocá-la. */
  private installed(): string {
    const app = dirname(dirname(dirname(this.options.exe)))
    // Aberto direto da imagem de instalação, ou de Downloads, o macOS o executa em um lugar só de leitura.
    if (!app.endsWith('.app') || app.startsWith('/Volumes/') || app.includes('/AppTranslocation/'))
      throw new Error('arraste o SentinelQA para a pasta Aplicativos e abra por lá.')
    try {
      for (const path of [app, dirname(app)]) accessSync(path, constants.W_OK)
    } catch {
      throw new Error('esta conta não pode trocar o aplicativo. Peça a um administrador deste Mac ou instale pelo terminal.')
    }
    return app
  }

  async download(version: string, onProgress: (percent: number) => void): Promise<void> {
    this.installed()
    const { folder, arch, base, request } = this.options
    const name = macPackage(version, arch)
    const get = async (file: string) => {
      const response = await request(`${base}/v${version}/${file}`)
      if (!response.ok || !response.body) throw new Error(`o GitHub respondeu ${response.status}.`)
      return response
    }
    const sums = await (await get('SHA256SUMS.txt')).text()
    const expected = sums.split('\n').find((line) => line.trimEnd().endsWith(`  ${name}`))?.split(' ')[0]
    if (!expected) throw new Error(`a versão ${version} não está completa no GitHub.`)

    // Pelo rm: o Electron trata o app.asar de uma sobra como pasta e não a apaga.
    await run('/bin/rm', ['-rf', folder])
    mkdirSync(folder, { recursive: true })
    await run('/bin/rm', ['-f', macFailure(folder)])
    const response = await get(name)
    const total = Number(response.headers.get('content-length')) || 0
    const hash = createHash('sha256')
    let received = 0
    const zip = join(folder, name)
    await pipeline(
      Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
      async function* (parts: AsyncIterable<Buffer>) {
        for await (const part of parts) {
          hash.update(part)
          received += part.length
          if (total) onProgress(Math.min(99, Math.floor((received / total) * 100)))
          yield part
        }
      },
      createWriteStream(zip),
    )
    if (hash.digest('hex') !== expected) throw new Error('o SHA256 do download não confere, e ele foi descartado.')
    const app = await (this.options.unpack ?? unpack)(zip, folder, version)
    if (!existsSync(app)) throw new Error('o pacote baixado não tem o aplicativo.')
    await run('/bin/rm', ['-f', zip])
    this.ready = app
  }

  /** Deixa a troca marcada para quando este processo terminar. */
  apply(reopen: boolean, pid = process.pid): void {
    if (!this.ready) return
    const child = spawn('/bin/sh', ['-c', SWAP, 'sh', String(pid), this.installed(), this.ready, macFailure(this.options.folder), reopen ? 'abrir' : ''], { detached: true, stdio: 'ignore' })
    child.unref()
    this.ready = null
  }
}
