import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createIdeConnector, openIde } from '../src/main/ide/connector'
import { DESK_TIMES, IdeDesk } from '../src/main/ide/desk'
import type { IdeClientStatus, IdeState } from '../src/shared/ide'

let state: IdeState
let opened: string[]
let desk: IdeDesk
beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 })
  opened = []
  desk = new IdeDesk((next) => (state = next), async (client) => void opened.push(client))
})
afterEach(() => {
  desk.stop()
  vi.useRealTimers()
})
const idOf = (text: string) => Number(/^Pedido (\d+)/.exec(text)![1])

it('sem ninguém à escuta, abre a IDE, espera e entrega quando a escuta começa', async () => {
  const answer = desk.ask('cursor', 'Organize o bug')
  expect(opened).toEqual(['cursor'])
  expect(state.requests).toMatchObject([{ client: 'cursor', state: 'espera', own: true }])
  const listener = desk.join('cursor')
  const request = await desk.wait(listener)
  expect(request).toContain('Organize o bug')
  expect(state.requests[0]!.state).toBe('andamento')
  expect(desk.answer(listener, idOf(request), 'pronto')).toBe(true)
  expect(await answer).toBe('pronto')
  expect(state.requests).toEqual([])
})

it('com o agente à escuta, o pedido chega sem abrir a IDE', async () => {
  const listener = desk.join('cursor')
  const waiting = desk.wait(listener)
  expect(state.listening).toEqual(['cursor'])
  void desk.ask('cursor', 'Primeiro').catch(() => {})
  expect(await waiting).toContain('Primeiro')
  expect(opened).toEqual([])
  expect(state.listening).toEqual([])
})

it('entre uma escuta e outra, espera antes de abrir a IDE', async () => {
  const listener = desk.join('cursor')
  const first = desk.ask('cursor', 'Primeiro')
  desk.answer(listener, idOf(await desk.wait(listener)), 'ok')
  await first
  opened = []
  void desk.ask('cursor', 'Segundo').catch(() => {})
  expect(state.requests[0]!.state).toBe('entregando')
  expect(opened).toEqual([])
  await vi.advanceTimersByTimeAsync(DESK_TIMES.gap)
  expect(opened).toEqual(['cursor'])
  expect(state.requests[0]!.state).toBe('espera')
})

it('cada chamada volta em menos de um minuto, e a escuta termina depois de 5 minutos sem pedido', async () => {
  const listener = desk.join('cursor')
  const started = Date.now()
  let text = ''
  for (let calls = 0; !text.includes('terminou') && calls < 20; calls++) {
    const before = Date.now()
    const call = desk.wait(listener)
    await vi.advanceTimersByTimeAsync(DESK_TIMES.hold)
    text = await call
    expect(Date.now() - before).toBeLessThan(60_000)
  }
  expect(text).toContain('Pare aqui')
  expect(Date.now() - started).toBeGreaterThanOrEqual(DESK_TIMES.idle)
  expect(Date.now() - started).toBeLessThan(DESK_TIMES.idle + DESK_TIMES.hold)
  // Uma escuta nova começa a contar do zero.
  const again = desk.wait(listener)
  await vi.advanceTimersByTimeAsync(DESK_TIMES.hold)
  expect(await again).toContain('Chame esperar_pedido de novo')
})

it('um pedido cancelado some, e a resposta atrasada é descartada', async () => {
  const listener = desk.join('cursor')
  const answer = desk.ask('cursor', 'Organize')
  const id = idOf(await desk.wait(listener))
  desk.cancel(id)
  await expect(answer).rejects.toThrow('cancelado')
  expect(state.requests).toEqual([])
  expect(desk.answer(listener, id, 'tarde')).toBe(false)
})

it('interromper o agente desiste do pedido', async () => {
  const controller = new AbortController()
  const answer = desk.ask('cursor', 'Decida', controller.signal)
  expect(state.requests[0]!.own).toBe(false)
  controller.abort()
  await expect(answer).rejects.toThrow('interrompida')
  expect(state.requests).toEqual([])
  await expect(desk.ask('cursor', 'Decida', controller.signal)).rejects.toThrow('interrompida')
})

it('quando a IDE fecha no meio, o pedido volta à espera e outra janela dela pode atender', async () => {
  const listener = desk.join('cursor')
  const answer = desk.ask('cursor', 'Organize')
  const id = idOf(await desk.wait(listener))
  opened = []
  desk.leave(listener)
  // O aplicativo não reabre uma IDE que a pessoa fechou.
  expect(opened).toEqual([])
  expect(state).toMatchObject({ online: [], requests: [{ id, state: 'espera' }] })
  const other = desk.join('cursor')
  expect(idOf(await desk.wait(other))).toBe(id)
  // Só quem está com o pedido responde.
  expect(desk.answer(listener, id, 'antiga')).toBe(false)
  expect(desk.answer(other, id, 'nova')).toBe(true)
  expect(await answer).toBe('nova')
})

it('um pedido nunca vai para outra IDE, nem quando só ela está à escuta', async () => {
  const claude = desk.join('claude')
  const waiting = desk.wait(claude)
  void desk.ask('cursor', 'Para o Cursor').catch(() => {})
  await vi.advanceTimersByTimeAsync(DESK_TIMES.hold)
  expect(await waiting).toContain('Nenhum pedido')
  expect(state.requests).toMatchObject([{ client: 'cursor', state: 'espera' }])
})

it('com a IDE ocupada, o segundo pedido espera a vez sem abrir outro chat', async () => {
  const listener = desk.join('cursor')
  const first = desk.ask('cursor', 'Primeiro')
  const id = idOf(await desk.wait(listener))
  opened = []
  void desk.ask('cursor', 'Segundo').catch(() => {})
  await vi.advanceTimersByTimeAsync(DESK_TIMES.gap * 3)
  expect(opened).toEqual([])
  desk.answer(listener, id, 'ok')
  await first
  expect(await desk.wait(listener)).toContain('Segundo')
  expect(opened).toEqual([])
})

it('se o pedido da frente é cancelado e o agente não volta, o seguinte abre a IDE', async () => {
  const first = desk.ask('cursor', 'Primeiro')
  const id = idOf(await desk.wait(desk.join('cursor')))
  void desk.ask('cursor', 'Segundo').catch(() => {})
  opened = []
  desk.cancel(id)
  await expect(first).rejects.toThrow('cancelado')
  await vi.advanceTimersByTimeAsync(DESK_TIMES.gap)
  expect(opened).toEqual(['cursor'])
})

it('uma resposta a um pedido que ainda não foi entregue é descartada', () => {
  void desk.ask('cursor', 'Novo').catch(() => {})
  expect(desk.answer(desk.join('cursor'), state.requests[0]!.id, 'de outra conversa')).toBe(false)
})

it('depois de uma pausa, a escuta recomeça a contar', async () => {
  const listener = desk.join('cursor')
  const call = desk.wait(listener)
  await vi.advanceTimersByTimeAsync(DESK_TIMES.hold)
  await call
  await vi.advanceTimersByTimeAsync(DESK_TIMES.idle * 2)
  const again = desk.wait(listener)
  await vi.advanceTimersByTimeAsync(DESK_TIMES.hold)
  expect(await again).toContain('Chame esperar_pedido de novo')
})

it('uma chamada à escuta cancelada na IDE deixa de contar como escuta', () => {
  let cancel = () => {}
  const idle = desk.join('claude')
  void desk.wait(idle, (stop) => (cancel = stop))
  expect(state.listening).toEqual(['claude'])
  cancel()
  expect(state.listening).toEqual([])
})

it('um pedido que o agente esqueceu volta para ele depois de um tempo, ou na hora se a pessoa pedir', async () => {
  const listener = desk.join('cursor')
  void desk.ask('cursor', 'Organize').catch(() => {})
  const id = idOf(await desk.wait(listener))
  const early = desk.wait(listener)
  await vi.advanceTimersByTimeAsync(DESK_TIMES.hold)
  expect(await early).toContain('Nenhum pedido')
  desk.reopen(id)
  expect(state.requests[0]!.state).toBe('espera')
  expect(idOf(await desk.wait(listener))).toBe(id)
  await vi.advanceTimersByTimeAsync(DESK_TIMES.lost + 1)
  expect(idOf(await desk.wait(listener))).toBe(id)
  // Quem só estava demorando ainda responde.
  desk.reopen(id)
  expect(desk.answer(listener, id, 'pronto')).toBe(true)
})

it('uma IDE que não abre deixa o pedido em espera, com o motivo', async () => {
  desk = new IdeDesk((next) => (state = next), (client) => openIde(client, async () => Promise.reject(new Error('sem programa'))))
  void desk.ask('vscode', 'Organize').catch(() => {})
  await vi.advanceTimersByTimeAsync(0)
  expect(state.requests).toMatchObject([{ state: 'espera', problem: expect.stringContaining('Não foi possível abrir VS Code') }])
})

it('os endereços só escrevem o texto no chat, sem enviar', async () => {
  const urls: string[] = []
  for (const client of ['cursor', 'vscode', 'claude']) await openIde(client, async (url) => void urls.push(url))
  expect(urls.map((url) => url.split('=')[0])).toEqual(['cursor://anysphere.cursor-deeplink/prompt?text', 'vscode://agents/new?prompt', 'claude-cli://open?q'])
  for (const url of urls) expect(decodeURIComponent(url)).toContain('esperar_pedido')
  await expect(openIde('claude', async () => {}, true)).rejects.toThrow('terminal')
  await expect(openIde('outra', async () => {})).rejects.toThrow('não sabe abrir')
})

it('a conexão lista cada IDE com o motivo das que não dão para usar', async () => {
  const client = (id: string, of: string, now: IdeClientStatus['state']) => ({ id, client: of, name: id, hint: '', state: now }) as IdeClientStatus
  const connector = createIdeConnector(desk, async () => [client('cursor', 'cursor', 'conectado'), client('copilot', 'vscode', 'nao-instalado'), client('vscode', 'vscode', 'disponivel'), client('claude', 'claude', 'nao-instalado')])
  const { state: ready, models } = await connector.status()
  expect(ready).toBe('pronto')
  expect(models.map(({ id, unavailable }) => [id, unavailable])).toEqual([['cursor', undefined], ['vscode', 'conecte em Configurações'], ['claude', 'não instalado']])
  await expect(connector.ask('x', 'vscode')).rejects.toThrow('VS Code não está conectado')
  await expect(connector.ask('x', '')).rejects.toThrow('Escolha qual IDE')
})

it('interromper encerra na hora a escuta da IDE, e o próximo pedido abre o chat sem esperar', async () => {
  const listener = desk.join('cursor')
  const waiting = desk.wait(listener)
  desk.halt('claude')
  expect(state.listening).toEqual(['cursor'])
  desk.halt('cursor')
  expect(await waiting).toContain('Pare aqui')
  expect(state.listening).toEqual([])
  void desk.ask('cursor', 'Novo').catch(() => {})
  expect(opened).toEqual(['cursor'])
  expect(await desk.wait(listener)).toContain('Novo')
})

it('interrompida enquanto pensava, a IDE para ao responder, mesmo que demore', async () => {
  const listener = desk.join('cursor')
  const controller = new AbortController()
  const answer = desk.ask('cursor', 'Decida', controller.signal)
  const id = idOf(await desk.wait(listener))
  controller.abort()
  desk.halt('cursor')
  await expect(answer).rejects.toThrow('interrompida')
  await vi.advanceTimersByTimeAsync(DESK_TIMES.lost * 2)
  expect(desk.answer(listener, id, 'tarde')).toBe(false)
  expect(await desk.wait(listener)).toContain('Pare aqui')
  // Depois de avisada, uma escuta que a pessoa iniciar vale normalmente.
  const again = desk.wait(listener)
  await vi.advanceTimersByTimeAsync(DESK_TIMES.hold)
  expect(await again).toContain('Chame esperar_pedido de novo')
})

it('com outro pedido para a mesma IDE, interromper um não encerra a escuta', async () => {
  const listener = desk.join('cursor')
  const first = desk.ask('cursor', 'Primeiro')
  const id = idOf(await desk.wait(listener))
  void desk.ask('cursor', 'Segundo').catch(() => {})
  desk.cancel(id)
  desk.halt('cursor')
  await expect(first).rejects.toThrow('cancelado')
  desk.answer(listener, id, 'tarde')
  expect(await desk.wait(listener)).toContain('Segundo')
})
