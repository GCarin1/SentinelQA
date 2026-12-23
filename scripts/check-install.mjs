// Instala o SentinelQA em silêncio, abre, confere a janela e a versão, e desinstala.
//   node scripts/check-install.mjs <versão>             Windows ou Mac, com o instalador em dist/
//   node scripts/check-install.mjs <versão> <programa>  só abre e confere um programa já empacotado
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { _electron } from 'playwright-core'

const [version, packaged] = process.argv.slice(2)
if (!version) throw new Error('Informe a versão.')

async function until(what, check) {
  for (let attempt = 0; attempt < 150; attempt++) {
    const found = await check()
    if (found) return found
    await wait(200)
  }
  throw new Error(`${what} em 30 segundos.`)
}

function silently(program) {
  const { status, error } = spawnSync(program, ['/S'], { stdio: 'inherit', timeout: 180_000 })
  if (error) throw error
  if (status !== 0) throw new Error(`${program} terminou com o código ${status}.`)
}

async function open(program) {
  const data = mkdtempSync(join(tmpdir(), 'sentinelqa-'))
  const app = await _electron.launch({
    executablePath: program,
    args: [`--user-data-dir=${data}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    timeout: 60_000,
  })
  try {
    const window = await until('A janela não abriu', () => app.windows().find((page) => page.url().endsWith('renderer/index.html')))
    await window.getByRole('heading', { name: 'Abra o sistema que você vai testar' }).waitFor({ timeout: 30_000 })
    const installed = await app.evaluate(({ app }) => app.getVersion())
    if (installed !== version) throw new Error(`A versão instalada é ${installed}, e não ${version}.`)
    console.log(`SentinelQA ${installed} abriu.`)
  } finally {
    await app.close()
  }
}

const tool = (...command) => execFileSync(command[0], command.slice(1), { stdio: 'inherit' })
const read = (...command) => execFileSync(command[0], command.slice(1), { encoding: 'utf8' }).trim()

/** O que a pessoa recebe no Mac: o aplicativo dentro da imagem, com a assinatura inteira, a versão e o processador certos. */
function fromImage(arch) {
  const image = resolve('dist', `SentinelQA-${version}-mac-${arch}.dmg`)
  const folder = mkdtempSync(join(tmpdir(), 'imagem-'))
  mkdirSync(join(folder, 'disco'))
  tool('hdiutil', 'attach', image, '-nobrowse', '-readonly', '-mountpoint', join(folder, 'disco'))
  const program = join(folder, 'SentinelQA.app')
  try {
    tool('ditto', join(folder, 'disco', 'SentinelQA.app'), program)
  } finally {
    tool('hdiutil', 'detach', join(folder, 'disco'), '-force')
  }
  tool('codesign', '--verify', '--deep', '--strict', program)
  const executable = join(program, 'Contents', 'MacOS', 'SentinelQA')
  const built = read('lipo', '-archs', executable)
  if (built !== (arch === 'x64' ? 'x86_64' : arch)) throw new Error(`O instalador ${arch} traz um programa para ${built}.`)
  const inside = read('plutil', '-extract', 'CFBundleShortVersionString', 'raw', join(program, 'Contents', 'Info.plist'))
  if (inside !== version) throw new Error(`O instalador ${arch} traz a versão ${inside}, e não ${version}.`)
  console.log(`Imagem ${arch}: assinatura, processador e versão conferidos.`)
  return executable
}

async function mac() {
  const programs = Object.fromEntries(['x64', 'arm64'].map((arch) => [arch, fromImage(arch)]))
  // O de outro processador só pode ser aberto em uma máquina dele.
  await open(programs[process.arch])
}

if (packaged) {
  await open(resolve(packaged))
} else if (process.platform === 'darwin') {
  await mac()
} else {
  const folder = join(process.env['LOCALAPPDATA'], 'Programs', 'SentinelQA')
  const program = join(folder, 'SentinelQA.exe')
  silently(resolve('dist', `SentinelQA-Setup-${version}.exe`))
  if (!existsSync(program)) throw new Error(`O instalador não criou ${program}.`)
  await open(program)
  silently(join(folder, 'Uninstall SentinelQA.exe'))
  // O desinstalador continua em segundo plano depois de responder.
  await until('O desinstalador não removeu o programa', () => !existsSync(program))
  console.log('Instalou, abriu e desinstalou.')
}
