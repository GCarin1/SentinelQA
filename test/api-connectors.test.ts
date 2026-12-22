import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_LIMITS } from '../src/shared/budget'
import { spentOn } from '../src/main/agents/connectors'
import { organize } from '../src/main/agents/organize'
import { evidence } from './fixtures'
import { createApiConnectors } from '../src/main/agents/api'
import { secureBase, siteOrigin } from '../src/main/http'
import { Vault } from '../src/main/vault'
import { anthropicStream } from './system'
import type { ApiConnectorId, KeyId } from '../src/shared/connectors'

interface Call {
  path: string
  headers: Record<string, string>
  body: Record<string, any>
}

let server: Server
let origin: string
let calls: Call[]
let reply: (call: Call) => { status?: number; body: string }
let keys: Partial<Record<KeyId, string>>
const endpoints = {} as Record<ApiConnectorId, string>
const connectors = createApiConnectors({
  key: (id) => keys[id] ?? null,
  endpoint: (id) => endpoints[id],
  fetch: (url, init) => fetch(url, init),
})
const json = (value: unknown, status = 200) => ({ status, body: JSON.stringify(value) })

beforeEach(async () => {
  calls = []
  keys = { anthropic: 'chave-a', openai: 'chave-o' }
  server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      const call = { path: request.url!, headers: request.headers as Record<string, string>, body: body ? JSON.parse(body) : {} }
      calls.push(call)
      const { status = 200, body: text } = reply(call)
      response.writeHead(status, { 'Content-Type': text.startsWith('event:') ? 'text/event-stream' : 'application/json' }).end(text)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  Object.assign(endpoints, { anthropic: origin, openai: `${origin}/v1`, ollama: origin, lmstudio: `${origin}/v1` })
})
afterEach(() => {
  vi.unstubAllEnvs()
  server.closeAllConnections()
  server.close()
})

const stream = (stop: string) => anthropicStream('resposta', stop)

it('Anthropic: usa a chave e o modelo escolhidos, e ignora credenciais do ambiente', async () => {
  vi.stubEnv('ANTHROPIC_BASE_URL', 'http://outro.exemplo')
  vi.stubEnv('ANTHROPIC_AUTH_TOKEN', 'token-do-ambiente')
  reply = () => ({ body: stream('end_turn') })
  expect(await connectors.anthropic.ask('pedido', 'modelo-x')).toEqual({ text: 'resposta', costUsd: null, usage: { input: 1, output: 2 } })
  expect(calls[0]!.path).toContain('/v1/messages')
  expect(calls[0]!.headers['authorization']).toBe('Bearer chave-a')
  expect(calls[0]!.headers['anthropic-beta']).toContain('server-side-fallback')
  expect(calls[0]!.body['fallbacks']).toBe('default')
  expect(calls[0]!.body['model']).toBe('modelo-x')
  expect(calls[0]!.body['messages']).toEqual([{ role: 'user', content: 'pedido' }])
})

it('Anthropic: recusa, resposta cortada e chave inválida viram motivo claro', async () => {
  reply = () => ({ body: stream('refusal') })
  await expect(connectors.anthropic.ask('x', 'm')).rejects.toThrow('recusou este pedido')
  reply = () => ({ body: stream('max_tokens') })
  await expect(connectors.anthropic.ask('x', 'm')).rejects.toThrow('limite de tamanho')
  reply = () => json({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 401)
  await expect(connectors.anthropic.ask('x', 'm')).rejects.toThrow('recusou a chave')
  expect((await connectors.anthropic.status()).state).toBe('sem-chave')
})

it('Anthropic: lista os modelos da conta', async () => {
  reply = () => json({ data: [{ id: 'm1', type: 'model', display_name: 'Modelo 1', created_at: '2026-01-01T00:00:00Z' }], has_more: false })
  expect(await connectors.anthropic.status()).toMatchObject({ state: 'pronto', models: [{ id: 'm1', label: 'Modelo 1' }] })
})

it('compatível com OpenAI: envia a chave, filtra a lista e descarta o raciocínio', async () => {
  reply = ({ path }) =>
    path.endsWith('/models')
      ? json({ data: [{ id: 'gpt-b' }, { id: 'text-embedding-3' }, { id: 'gpt-a' }] })
      : json({ choices: [{ finish_reason: 'stop', message: { content: '<think>{ hum }</think>{"a":1}' } }] })
  expect((await connectors.openai.status()).models.map(({ id }) => id)).toEqual(['gpt-a', 'gpt-b'])
  expect((await connectors.openai.ask('pedido', 'gpt-a')).text).toBe('{"a":1}')
  expect(calls[1]).toMatchObject({ path: '/v1/chat/completions', body: { model: 'gpt-a' } })
  expect(calls[1]!.headers['authorization']).toBe('Bearer chave-o')
})

it('a chave não é enviada sem criptografia para outro computador', async () => {
  endpoints.openai = 'http://192.168.0.10/v1'
  await expect(connectors.openai.ask('x', 'm')).rejects.toThrow('https')
  expect(calls).toHaveLength(0)
})

it('Ollama: reserva contexto para o pedido inteiro e não envia chave', async () => {
  reply = ({ path }) => (path === '/api/tags' ? json({ models: [{ name: 'qwen3:8b' }] }) : json({ done_reason: 'stop', message: { content: 'ok' } }))
  expect((await connectors.ollama.status()).models).toEqual([{ id: 'qwen3:8b', label: 'qwen3:8b' }])
  await connectors.ollama.ask('a'.repeat(60_000), 'qwen3:8b')
  expect(calls[1]!.body['options'].num_ctx).toBeGreaterThanOrEqual(24_096)
  expect(calls[1]!.headers['authorization']).toBeUndefined()
})

it('LM Studio: não envia a chave da OpenAI', async () => {
  reply = () => json({ choices: [{ message: { content: 'ok' } }] })
  await connectors.lmstudio.ask('x', 'm')
  expect(calls[0]!.headers['authorization']).toBeUndefined()
})

it('servidor local desligado, sem modelo e pedido interrompido', async () => {
  await expect(connectors.ollama.ask('x', '')).rejects.toThrow('Escolha o modelo')
  endpoints.ollama = 'http://127.0.0.1:9'
  expect((await connectors.ollama.status()).state).toBe('desligado')
  await expect(connectors.lmstudio.ask('x', 'm', AbortSignal.abort())).rejects.toThrow('interrompida')
})

it('o cofre grava a chave cifrada, apaga e recusa gravar sem criptografia', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'cofre-')), 'chaves.json')
  const cipher = {
    available: true,
    isEncryptionAvailable: () => cipher.available,
    encryptString: (text: string) => Buffer.from([...text].reverse().join('')),
    decryptString: (data: Buffer) => [...data.toString()].reverse().join(''),
  }
  const vault = new Vault(file, cipher)
  vault.set('openai', ' segredo ')
  expect(vault.get('openai')).toBe('segredo')
  expect(readFileSync(file, 'utf8')).not.toContain('segredo')
  vault.set('openai', '')
  expect(vault.has('openai')).toBe(false)
  cipher.available = false
  expect(() => vault.set('openai', 'segredo')).toThrow('sem criptografia')
  expect(readFileSync(file, 'utf8')).toBe('{}')
})

it('a chave não volta na mensagem de erro do servidor', async () => {
  reply = ({ headers }) => json({ error: { message: `negado para ${headers['authorization']}` } }, 403)
  await expect(connectors.openai.ask('x', 'm')).rejects.toThrow('negado para Bearer [chave]')
  expect((await connectors.openai.status()).detail).not.toContain('chave-o')
  expect((await connectors.anthropic.status()).detail).not.toContain('chave-a')
})

it('um endereço errado que responde não vira pedido para baixar modelo', async () => {
  reply = () => json({ error: 'Unexpected endpoint or method.' })
  for (const id of ['lmstudio', 'ollama'] as const) {
    expect(await connectors[id].status()).toMatchObject({ state: 'incompativel', detail: expect.stringContaining('Confira o endereço') })
  }
})

it('a Anthropic não segue redirecionamento para outro servidor', async () => {
  let reached = 0
  const other = createServer((_, response) => (reached++, response.writeHead(400).end('{}')))
  await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve))
  const { port } = other.address() as AddressInfo
  server.removeAllListeners('request').on('request', (request, response) => response.writeHead(307, { location: `http://127.0.0.1:${port}${request.url}` }).end())
  await expect(connectors.anthropic.ask('x', 'm')).rejects.toThrow('conectar')
  other.close()
  expect(reached).toBe(0)
})

it('o endereço com erro de digitação identifica o mesmo servidor em todo lugar', () => {
  expect(secureBase(' https:/proxy.exemplo/v1/ ', true)).toBe('https://proxy.exemplo/v1')
  expect(siteOrigin('https:/proxy.exemplo/v1')).toBe('https://proxy.exemplo')
  expect(siteOrigin('https:\\\\outro.exemplo')).toBe('https://outro.exemplo')
  expect(siteOrigin('empresa.atlassian.net/jira')).toBe('https://empresa.atlassian.net')
  expect(() => secureBase('localhost:11434', false)).toThrow('Comece com http')
  expect(() => secureBase('https://x.test/v1?a=1', false)).toThrow('sem ?')
  const withUser = new URL('https://x.test')
  withUser.username = 'eu'
  expect(() => secureBase(withUser.href, false)).toThrow('senha no endereço')
})

it('o cofre limpa uma chave colada e aceita um arquivo danificado', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'cofre-')), 'chaves.json')
  const vault = new Vault(file, { isEncryptionAvailable: () => true, encryptString: (text) => Buffer.from(text), decryptString: (data) => data.toString() })
  for (const broken of ['null', '123', '[]', '{']) {
    writeFileSync(file, broken)
    expect(vault.has('openai')).toBe(false)
  }
  vault.set('openai', 'fic\nti\u200bcia')
  expect(vault.get('openai')).toBe('ficticia')
  expect(() => vault.set('openai', 'fic…cia')).toThrow('Copie de novo')
})

it('Anthropic: marca o começo fixo para cache só quando há um, sem mudar o texto', async () => {
  reply = () => ({ body: anthropicStream('ok', 'end_turn', { input_tokens: 40, cache_read_input_tokens: 900, cache_creation_input_tokens: 60 }) })
  const { usage } = await connectors.anthropic.ask('regras fixas|tela', 'm', undefined, 12)
  expect(calls[0]!.body['messages'][0].content).toEqual([
    { type: 'text', text: 'regras fixas', cache_control: { type: 'ephemeral' } },
    { type: 'text', text: '|tela' },
  ])
  // A API conta à parte o que leu e o que gravou no cache. O registro soma tudo na entrada.
  expect(usage).toEqual({ input: 1000, output: 2, cached: 900 })
  reply = () => ({ body: anthropicStream('ok', 'end_turn', { input_tokens: 40, cache_creation_input_tokens: 960 }) })
  expect((await connectors.anthropic.ask('regras fixas|tela', 'm', undefined, 12)).usage).toEqual({ input: 1000, output: 2, cached: 0 })
  // Um bloco vazio seria recusado pela API.
  for (const fixed of [0, 4]) {
    await connectors.anthropic.ask('tudo', 'm', undefined, fixed)
    expect(calls.at(-1)!.body['messages'][0].content).toBe('tudo')
  }
})

it('cada servidor registra o consumo que informou, e a falta dele não vira zero', async () => {
  const choices = [{ message: { content: 'ok' } }]
  reply = () => json({ choices, usage: { prompt_tokens: 100, completion_tokens: 5, prompt_tokens_details: { cached_tokens: 64 } } })
  expect((await connectors.openai.ask('x', 'm')).usage).toEqual({ input: 100, output: 5, cached: 64 })
  reply = () => json({ choices, usage: { prompt_tokens: 100, completion_tokens: 5 } })
  expect((await connectors.lmstudio.ask('x', 'm')).usage).toEqual({ input: 100, output: 5 })
  reply = () => json({ message: { content: 'ok' }, prompt_eval_count: 30, eval_count: 4 })
  expect((await connectors.ollama.ask('x', 'm')).usage).toEqual({ input: 30, output: 4 })
  for (const usage of [undefined, null, {}, { prompt_tokens: 'muitos', completion_tokens: -1 }]) {
    reply = () => json({ choices, usage })
    expect(await connectors.openai.ask('x', 'm')).not.toHaveProperty('usage')
  }
  // O Ollama pode omitir a contagem da entrada.
  reply = () => json({ message: { content: 'ok' }, eval_count: 4 })
  expect(await connectors.ollama.ask('x', 'm')).not.toHaveProperty('usage')
})

it('uma resposta cortada, recusada, vazia ou fora do formato leva junto o consumo', async () => {
  const usage = { prompt_tokens: 30, completion_tokens: 4 }
  const failed = async (id: ApiConnectorId, body: string) => {
    reply = () => ({ body })
    return spentOn(await connectors[id].ask('x', 'm').then(() => null, (error) => error))
  }
  const expected = { costUsd: null, usage: { input: 30, output: 4 } }
  expect(await failed('openai', JSON.stringify({ choices: [{ finish_reason: 'length', message: { content: 'x' } }], usage }))).toEqual(expected)
  expect(await failed('lmstudio', JSON.stringify({ choices: [{ message: { content: ' ' } }], usage }))).toEqual(expected)
  expect(await failed('ollama', JSON.stringify({ done_reason: 'length', message: { content: 'x' }, prompt_eval_count: 30, eval_count: 4 }))).toEqual(expected)
  for (const stop of ['refusal', 'max_tokens']) expect((await failed('anthropic', stream(stop))).usage).toEqual({ input: 1, output: 2 })
  reply = () => json({ choices: [{ message: { content: 'fora do formato' } }], usage })
  expect(spentOn(await organize(connectors.openai, 'm', 'nota', evidence, false, DEFAULT_LIMITS).then(() => null, (error) => error))).toEqual(expected)
})
