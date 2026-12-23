// Instala o SentinelQA em silêncio, abre, confere a janela e a versão, atualiza com uma IDE aberta, e desinstala.
//   node scripts/check-install.mjs <versão>             Windows ou Mac, com o instalador em dist/
//   node scripts/check-install.mjs <versão> <programa>  só abre e confere um programa já empacotado
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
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

function silently(program, ...options) {
  const { status, error } = spawnSync(program, [...options, '/S'], { stdio: 'inherit', timeout: 180_000 })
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

/** O que sobrou na pasta, quem ainda roda dela e o que está preso. */
function explain(folder) {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name)
    let state = 'livre'
    try {
      renameSync(path, `${path}.x`)
      renameSync(`${path}.x`, path)
    } catch (error) {
      state = error.code
    }
    console.log(`  ${name}: ${statSync(path).isDirectory() ? 'pasta' : statSync(path).size}, ${state}`)
  }
  spawnSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Path -like '*SentinelQA*' -or $_.CommandLine -like '*SentinelQA*' } | Select-Object ProcessId, Name, CommandLine | Format-List"], { stdio: 'inherit' })
}

/** Como a IDE: mantém um processo do SentinelQA que prende o pacote dele, e o abre de novo sempre que cai. */
function openIde(program) {
  const script = join(mkdtempSync(join(tmpdir(), 'ide-')), 'ide.js')
  writeFileSync(script, `require('fs').readFileSync(${JSON.stringify(join(dirname(program), 'resources', 'app.asar', 'package.json'))}); console.log('ligado'); setInterval(() => {}, 1000)`)
  const ide = { opened: 0, close() {} }
  let child = null
  let closed = false
  const start = () => {
    if (closed) return
    const again = () => setTimeout(start, 100)
    try {
      child = spawn(program, [script], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
      child.stdout.once('data', () => ide.opened++)
      child.once('error', again).once('exit', again)
    } catch {
      again()
    }
  }
  ide.close = () => {
    closed = true
    child?.removeAllListeners('exit').kill()
  }
  start()
  return ide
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
  const ide = openIde(program)
  try {
    await until('O processo da IDE não abriu', () => ide.opened > 0)
    // O instalador roda fora deste processo, para a IDE poder reagir enquanto ele troca os arquivos.
    const update = spawn(resolve('dist', `SentinelQA-Setup-${version}.exe`), ['--updated', '/S'], { stdio: 'inherit' })
    const code = await new Promise((done, failed) => update.once('error', failed).once('exit', done))
    if (code !== 0) {
      explain(folder)
      throw new Error(`A atualização com a IDE aberta terminou com o código ${code}.`)
    }
  } finally {
    ide.close()
  }
  await open(program)
  console.log('Atualizou com a IDE aberta.')
  silently(join(folder, 'Uninstall SentinelQA.exe'))
  // O desinstalador continua em segundo plano depois de responder.
  await until('O desinstalador não removeu o programa', () => !existsSync(program))
  console.log('Instalou, abriu, atualizou e desinstalou.')
}
