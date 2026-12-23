// Roda todos os testes de ponta a ponta. No Linux, em três partes ao mesmo tempo, cada uma com a sua tela virtual:
// na mesma tela, as janelas disputam o foco e tudo fica mais lento. Com mais de dois aplicativos por parte, os testes de agentes em paralelo perdem o prazo. Nos outros sistemas, um arquivo por vez.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const vitest = join(dirname(createRequire(import.meta.url).resolve('vitest/package.json')), 'vitest.mjs')
const parts = process.platform === 'linux' ? 3 : 1

const run = (part) =>
  new Promise((resolve) => {
    const args = [vitest, 'run', 'test/e2e', `--shard=${part}/${parts}`, ...(parts > 1 ? ['--maxWorkers=2'] : [])]
    const child = parts > 1 ? spawn('xvfb-run', ['-a', process.execPath, ...args]) : spawn(process.execPath, args)
    const output = []
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => output.push(chunk))
    child.on('error', (error) => output.push(Buffer.from(`${error.message}\n`)))
    // A saída sai inteira no fim: a de três partes misturada não se lê.
    child.on('close', (code) => {
      process.stdout.write(`\nParte ${part} de ${parts}\n${Buffer.concat(output)}`)
      resolve(code === 0)
    })
  })

const results = await Promise.all(
  Array.from({ length: parts }, async (_, index) => {
    // Duas telas pedidas no mesmo instante podem escolher o mesmo número.
    await new Promise((resolve) => setTimeout(resolve, index * 700))
    return run(index + 1)
  }),
)
if (!results.every(Boolean)) {
  console.error('\nHá testes de ponta a ponta com falha.')
  process.exitCode = 1
}
