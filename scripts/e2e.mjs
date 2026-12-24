// Roda todos os testes de ponta a ponta. No Linux, oito arquivos por vez, cada um em uma tela virtual:
// na mesma tela, as janelas disputam o foco e tudo fica mais lento. Nos outros sistemas, um arquivo por vez.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const vitest = join(dirname(createRequire(import.meta.url).resolve('vitest/package.json')), 'vitest.mjs')
const slots = process.platform === 'linux' ? 8 : 1

/** O próprio Xvfb escolhe um número livre e diz qual foi. */
const openScreen = () =>
  new Promise((resolve, reject) => {
    const screen = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1280x1024x24', '-nolisten', 'tcp'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] })
    screen.on('error', reject)
    screen.on('exit', () => reject(new Error('A tela virtual não abriu.')))
    screen.stdio[3].once('data', (number) => resolve({ screen, display: `:${String(number).trim()}` }))
  })

const screens = slots > 1 ? await Promise.all(Array.from({ length: slots }, openScreen)) : []
// `test/app.ts` dá a cada vaga do vitest a tela dela.
const env = { ...process.env, ...(screens.length && { E2E_DISPLAYS: screens.map(({ display }) => display).join(' ') }) }
const child = spawn(process.execPath, [vitest, 'run', 'test/e2e', `--maxWorkers=${slots}`], { env, stdio: 'inherit' })
child.on('close', (code) => {
  for (const { screen } of screens) screen.kill()
  process.exitCode = code ?? 1
})
