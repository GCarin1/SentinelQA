import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IdeRegistry, launchFor } from '../src/main/ide/register'
import { IdeServer } from '../src/main/ide/server'

let home: string
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'ide-'))
  for (const name of ['HOME', 'USERPROFILE']) vi.stubEnv(name, home)
  vi.stubEnv('APPDATA', join(home, '.config'))
  vi.stubEnv('XDG_CONFIG_HOME', join(home, '.config'))
  vi.stubEnv('COPILOT_HOME', undefined)
  vi.stubEnv('PATH', home)
})
afterEach(() => vi.unstubAllEnvs())

describe('conexão com as IDEs', () => {
  const registry = new IdeRegistry(launchFor('/app/mcp.js', '/dados/ponte.json'))
  const state = async (id: string) => (await registry.status()).find((client) => client.id === id)!

  it('Cursor: preserva os outros servidores ao conectar e ao desconectar', async () => {
    expect((await state('cursor')).state).toBe('nao-instalado')
    mkdirSync(join(home, '.cursor'))
    const file = join(home, '.cursor', 'mcp.json')
    const before = { mcpServers: { outro: { command: 'x', env: { A: '1' } } }, preferencia: true }
    writeFileSync(file, '\uFEFF' + JSON.stringify(before))
    await registry.connect('cursor')
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    expect(saved).toMatchObject(before)
    expect(saved.mcpServers.sentinelqa).toEqual({
      type: 'stdio',
      command: process.execPath,
      args: ['/app/mcp.js', '/dados/ponte.json', 'cursor'],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    })
    expect((await state('cursor')).state).toBe('conectado')
    await registry.disconnect('cursor')
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(before)
  })

  it('VS Code: grava o formato atual e o anterior', async () => {
    mkdirSync(join(home, '.config', 'Code', 'User'), { recursive: true })
    await registry.connect('copilot')
    await registry.connect('vscode')
    const current = JSON.parse(readFileSync(join(home, '.copilot', 'mcp-config.json'), 'utf8'))
    expect(current.mcpServers.sentinelqa).toMatchObject({ type: 'stdio', tools: ['*'] })
    const old = JSON.parse(readFileSync(join(home, '.config', 'Code', 'User', 'mcp.json'), 'utf8'))
    expect(old.servers.sentinelqa.command).toBe(process.execPath)
  })

  it('não altera um arquivo que não consegue ler', async () => {
    mkdirSync(join(home, '.cursor'))
    const file = join(home, '.cursor', 'mcp.json')
    for (const content of ['{ // comentário\n "mcpServers": {} }', '{"mcpServers": []}', '[]']) {
      writeFileSync(file, content)
      await expect(registry.connect('cursor')).rejects.toThrow('não foi alterado')
      expect(readFileSync(file, 'utf8')).toBe(content)
      expect((await state('cursor')).state).toBe('erro')
    }
  })

  it('avisa quando a conexão aponta para outra instalação', async () => {
    mkdirSync(join(home, '.cursor'))
    await new IdeRegistry(launchFor('/antigo/mcp.js', '/dados/ponte.json')).connect('cursor')
    expect(await state('cursor')).toMatchObject({ state: 'disponivel', detail: expect.stringContaining('outra instalação') })
  })
})

it('o canal local recusa quem não tem o segredo e some ao fechar', async () => {
  const file = join(home, 'ponte.json')
  let sessions = 0
  const server = new IdeServer(file, () => (sessions++, { call: async (tool) => `feito ${tool}`, close: () => {} }))
  await server.start()
  if (process.platform !== 'win32') expect(statSync(file).mode & 0o077).toBe(0)
  const { path, token } = JSON.parse(readFileSync(file, 'utf8'))
  const talk = (hello: object) =>
    new Promise<string>((resolve) => {
      let received = ''
      const socket = connect(path, () => socket.write(`${JSON.stringify(hello)}\n${JSON.stringify({ id: 1, tool: 'x', args: {} })}\n`))
      socket.on('data', (data) => {
        received += data
        socket.end()
      })
      socket.on('error', () => {})
      socket.on('close', () => resolve(received))
    })
  expect(await talk({ token: 'errado', client: 'a' })).toBe('')
  expect(sessions).toBe(0)
  expect(await talk({ token, client: 'a' })).toContain('feito x')
  server.stop()
  expect(existsSync(file)).toBe(false)
})

it('uma chamada à escuta não segura as outras da mesma IDE e pode ser cancelada', async () => {
  const file = join(home, 'ponte.json')
  let release = (_text: string) => {}
  const server = new IdeServer(file, () => ({
    call: (tool, _args, onCancel) => {
      if (tool !== 'esperar_pedido') return Promise.resolve(`feito ${tool}`)
      onCancel(() => release('cancelado'))
      return new Promise((resolve) => (release = resolve))
    },
    close: () => {},
  }))
  await server.start()
  const { path, token } = JSON.parse(readFileSync(file, 'utf8'))
  const replies: string[] = []
  const socket = connect(path)
  socket.on('data', (data) => replies.push(...String(data).trim().split('\n')))
  const send = (message: object) => socket.write(`${JSON.stringify(message)}\n`)
  send({ token, client: 'a' })
  send({ id: 1, tool: 'esperar_pedido', args: {} })
  send({ id: 2, tool: 'listar_testes', args: {} })
  await vi.waitFor(() => expect(replies).toEqual(['{"id":2,"text":"feito listar_testes"}']))
  send({ cancel: 1 })
  await vi.waitFor(() => expect(replies[1]).toBe('{"id":1,"text":"cancelado"}'))
  socket.end()
  server.stop()
})
