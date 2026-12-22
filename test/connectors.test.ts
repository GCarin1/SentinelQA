import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { connectors, parseCursorModels } from '../src/main/agents/connectors'

/** CLI falso que registra como foi chamado e devolve uma resposta combinada. */
function fakeCli(dir: string, name: string, reply: string) {
  const file = join(dir, name)
  writeFileSync(
    file,
    `#!/usr/bin/env node
const fs = require('node:fs')
const args = process.argv.slice(2)
const input = args.includes('-p') ? fs.readFileSync(0, 'utf8') : ''
const pedido = fs.existsSync('pedido.md') ? fs.readFileSync('pedido.md', 'utf8') : ''
fs.writeFileSync(${JSON.stringify(join(dir, 'chamada.json'))}, JSON.stringify({ args, input, pedido, env: process.env, cwd: process.cwd() }))
${reply}
`,
  )
  chmodSync(file, 0o755)
}

describe.skipIf(process.platform === 'win32')('conectores de assinatura', () => {
  let dir: string
  const call = () => JSON.parse(readFileSync(join(dir, 'chamada.json'), 'utf8'))

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'cli-'))
    vi.stubEnv('PATH', dir + delimiter + process.env['PATH'])
    vi.stubEnv('ANTHROPIC_API_KEY', 'chave')
    vi.stubEnv('CURSOR_API_KEY', 'chave')
  })
  afterEach(() => vi.unstubAllEnvs())

  it('Claude: usa o modelo escolhido, sem ferramentas e sem chave de API', async () => {
    fakeCli(dir, 'claude', `console.log(JSON.stringify({ is_error: false, result: 'resposta', total_cost_usd: 0.02, usage: { input_tokens: 3, cache_creation_input_tokens: 10, cache_read_input_tokens: 20, output_tokens: 7 } }))`)
    expect(await connectors.claude.ask('meu pedido', 'opus')).toEqual({ text: 'resposta', costUsd: 0.02, usage: { input: 33, output: 7, cached: 20 } })
    const { args, input, env, cwd } = call()
    expect(input).toBe('meu pedido')
    expect(args[args.indexOf('--model') + 1]).toBe('opus')
    expect(args[args.indexOf('--tools') + 1]).toBe('')
    expect(env.ANTHROPIC_API_KEY).toBeUndefined()
    expect(existsSync(cwd)).toBe(false)
  })

  it('Cursor: usa o modelo escolhido, em modo somente leitura e sem chave de API', async () => {
    fakeCli(dir, 'cursor-agent', `console.log(JSON.stringify({ type: 'result', is_error: false, result: 'resposta' }))`)
    expect(await connectors.cursor.ask('meu pedido', 'gpt-5')).toEqual({ text: 'resposta', costUsd: null })
    const { args, pedido, env } = call()
    expect(pedido).toBe('meu pedido')
    expect(args[args.indexOf('--model') + 1]).toBe('gpt-5')
    expect(args[args.indexOf('--mode') + 1]).toBe('ask')
    expect(args).not.toContain('--force')
    expect(env.CURSOR_API_KEY).toBeUndefined()
  })

  it('mostra o motivo quando o CLI falha', async () => {
    fakeCli(dir, 'claude', `console.log(JSON.stringify({ is_error: true, result: 'limite atingido', total_cost_usd: 0.01, usage: { input_tokens: 3, output_tokens: 7 } })); process.exit(1)`)
    await expect(connectors.claude.ask('x', '')).rejects.toMatchObject({ message: expect.stringContaining('limite atingido'), costUsd: 0.01, usage: { input: 3, output: 7 } })
  })

  it('recusa nome de modelo com caracteres de shell', async () => {
    fakeCli(dir, 'claude', '')
    await expect(connectors.claude.ask('x', 'a & calc')).rejects.toThrow('modelo inválido')
  })

  it('informa quando falta entrar na conta', async () => {
    fakeCli(dir, 'claude', `console.log(args[0] === 'auth' ? '{"loggedIn":false}' : '--tools')`)
    expect((await connectors.claude.status()).state).toBe('sem-login')
    fakeCli(dir, 'cursor-agent', `console.log('{"isAuthenticated":false}')`)
    expect((await connectors.cursor.status()).state).toBe('sem-login')
  })

  it('lê a lista de modelos do Cursor', () => {
    const output = '\u001b[2mAvailable models\u001b[22m\n\n\u001b[36mauto\u001b[39m \u001b[2m- Auto\u001b[22m (default)\ngpt-5 - GPT-5\n\nTip: use --model <id>'
    expect(parseCursorModels(output)).toEqual([
      { id: 'auto', label: 'Auto (default)' },
      { id: 'gpt-5', label: 'GPT-5' },
    ])
  })
})

it('o código dos conectores não referencia os arquivos de credencial dos CLIs', () => {
  for (const file of ['run.ts', 'connectors.ts', 'organize.ts']) {
    const source = readFileSync(join(__dirname, '../src/main/agents', file), 'utf8')
    expect(source).not.toMatch(/\.credentials|auth\.json|oauth|accessToken|keychain/i)
  }
})
