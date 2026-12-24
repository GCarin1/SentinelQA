import { createHash, randomBytes, X509Certificate } from 'node:crypto'
import { once } from 'node:events'
import { createServer as createPlain, request as plainRequest, type IncomingMessage, type RequestListener } from 'node:http'
import { createServer as createSecure, request as secureRequest } from 'node:https'
import { connect as dial, createServer as createListener, type AddressInfo, type Socket } from 'node:net'
import { networkInterfaces, tmpdir } from 'node:os'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { connect, createServer, type TLSSocket } from 'node:tls'
import { gzipSync } from 'node:zlib'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { androidFileName, certificateFor, createAuthority, expired, type Pair } from '../src/main/android/certificate'
import { AppNetwork, Authority } from '../src/main/android/network'
import type { Adb } from '../src/main/android/adb'
import { AppProxy, type ProxyOptions } from '../src/main/android/proxy'

const DAY = 24 * 60 * 60 * 1000

const until = (check: () => void) => vi.waitFor(check, { timeout: 5000, interval: 20 })

describe('certificado próprio', () => {
  const authority = createAuthority()

  it('assina um endereço que uma conexão HTTPS aceita só com a autoridade instalada', async () => {
    const server = createServer(certificateFor('api.exemplo.com', authority), (socket) => socket.end('ok'))
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const { port } = server.address() as AddressInfo
    const reach = (servername: string, ca?: string) =>
      new Promise<string>((resolve) => {
        const socket = connect({ port, host: '127.0.0.1', servername, ...(ca && { ca }) }, () => socket.destroy() && resolve('aceito'))
        socket.on('error', (error) => resolve((error as NodeJS.ErrnoException).code ?? error.message))
      })
    expect(await reach('api.exemplo.com', authority.cert)).toBe('aceito')
    expect(await reach('outro.exemplo.com', authority.cert)).toBe('ERR_TLS_CERT_ALTNAME_INVALID')
    expect(await reach('api.exemplo.com')).not.toBe('aceito')
    expect(await reach('api.exemplo.com', createAuthority().cert)).not.toBe('aceito')
    server.close()
  })

  it('a autoridade vale um ano, e o certificado de um endereço não assina outros', () => {
    const root = new X509Certificate(authority.cert)
    expect(root.ca).toBe(true)
    expect(new Date(root.validTo).getTime() - Date.now()).toBeLessThanOrEqual(365 * DAY)
    expect(new X509Certificate(certificateFor('10.0.2.2', authority).cert).ca).toBe(false)
    expect(new X509Certificate(certificateFor('10.0.2.2', authority).cert).checkIP('10.0.2.2')).toBe('10.0.2.2')
    expect(expired(authority.cert)).toBe(false)
    expect(expired(authority.cert, Date.now() + 365 * DAY)).toBe(true)
  })

  it('cada autoridade tem um nome próprio, no formato que o Android procura', () => {
    expect(androidFileName(authority.cert)).toMatch(/^[0-9a-f]{8}\.0$/)
    expect(androidFileName(createAuthority().cert)).not.toBe(androidFileName(authority.cert))
  })
})

describe('proxy do celular', () => {
  // `server` faz o papel da autoridade do sistema testado. `mine` é a do SentinelQA.
  const [server, mine] = [createAuthority(), createAuthority()]
  const closing: (() => void)[] = []
  const later: (() => void)[] = []
  afterEach(() => later.splice(0).forEach((close) => close()))
  afterAll(() => closing.forEach((close) => close()))

  const listen = async (handler: RequestListener, pair: Pair | null) => {
    const api = pair ? createSecure(pair, handler) : createPlain(handler)
    api.listen(0, '127.0.0.1')
    await once(api, 'listening')
    closing.push(() => (api.closeAllConnections(), api.close()))
    return { api, port: (api.address() as AddressInfo).port }
  }
  const start = async (options: Partial<ProxyOptions> = {}) => {
    const hosts: string[] = []
    const proxy = new AppProxy({
      authority: () => mine,
      chosen: (host) => host === 'api.teste',
      route: async () => null,
      trusted: () => [server.cert],
      alias: () => '127.0.0.1',
      onHost: (host) => hosts.push(host),
      onChange: () => {},
      ...options,
    })
    await proxy.open()
    later.push(() => proxy.close())
    return { proxy, hosts }
  }
  /** O que o Android faz: pede o túnel ao proxy e negocia o HTTPS por dentro. */
  const tunnel = async (proxy: AppProxy, host: string, port: number, ca: string): Promise<TLSSocket> => {
    const socket: Socket = dial(proxy.port, '127.0.0.1')
    socket.write(`CONNECT ${host}:${port} HTTP/1.1\r\nHost: ${host}:${port}\r\n\r\n`)
    const [answer] = (await once(socket, 'data')) as [Buffer]
    if (!answer.toString().includes(' 200 ')) throw new Error(answer.toString().split('\r\n')[0])
    const secure = connect({ socket, servername: host, ca })
    await once(secure, 'secureConnect')
    return secure
  }
  const call = async (socket: Socket, host: string, path: string, options: { method?: string; headers?: Record<string, string>; body?: string | Buffer } = {}) => {
    const outgoing = secureRequest({ createConnection: () => socket, host, path, method: options.method ?? 'GET', headers: options.headers })
    outgoing.end(options.body)
    const [response] = (await once(outgoing, 'response')) as [IncomingMessage]
    const parts: Buffer[] = []
    for await (const part of response) parts.push(part as Buffer)
    return { status: response.statusCode, headers: response.headers, body: Buffer.concat(parts) }
  }
  const echo: RequestListener = async (request, response) => {
    const parts: Buffer[] = []
    for await (const part of request) parts.push(part as Buffer)
    const body = Buffer.concat(parts)
    response.setHeader('content-type', 'application/json')
    response.setHeader('content-encoding', 'gzip')
    response.statusCode = 201
    response.end(gzipSync(JSON.stringify({ path: request.url, method: request.method, headers: request.rawHeaders, hash: createHash('sha256').update(body).digest('hex') })))
  }

  it('anota a chamada HTTPS de um endereço escolhido, que chega igual ao servidor e volta igual ao aplicativo', async () => {
    const { port } = await listen(echo, certificateFor('api.teste', server))
    const { proxy, hosts } = await start()
    const secure = await tunnel(proxy, 'api.teste', port, mine.cert)
    const body = JSON.stringify({ pedido: 7, nome: 'João' })
    const answer = await call(secure, 'api.teste', '/v1/pedidos?x=1', { method: 'POST', headers: { 'X-Origem': 'aplicativo', 'Content-Type': 'application/json' }, body })
    const { gunzipSync } = await import('node:zlib')
    const got = JSON.parse(gunzipSync(answer.body).toString()) as { path: string; headers: string[]; hash: string }
    expect(answer.status).toBe(201)
    expect(got).toMatchObject({ path: '/v1/pedidos?x=1', hash: createHash('sha256').update(body).digest('hex') })
    expect(got.headers).toEqual(expect.arrayContaining(['X-Origem', 'aplicativo']))
    expect(got.headers.join()).not.toMatch(/via|forwarded|sentinel/i)
    expect(hosts).toEqual(['api.teste'])
    const [entry] = proxy.list()
    expect(entry).toMatchObject({ method: 'POST', url: `https://api.teste:${port}/v1/pedidos?x=1`, status: 201, type: 'fetch', error: null })
    expect(entry).not.toHaveProperty('requestBody')
    expect(entry!.durationMs).toBeGreaterThanOrEqual(0)
    expect(proxy.detail(entry!.id)).toMatchObject({ requestBody: body, responseBody: expect.stringContaining('"path":"/v1/pedidos?x=1"'), requestHeaders: { 'x-origem': 'aplicativo' } })
  })

  it('passa fechado um endereço não escolhido, com o certificado do próprio servidor', async () => {
    const pair = certificateFor('banco.teste', server)
    const { port } = await listen(echo, pair)
    const { proxy, hosts } = await start()
    const secure = await tunnel(proxy, 'banco.teste', port, server.cert)
    expect(secure.getPeerX509Certificate()!.fingerprint256).toBe(new X509Certificate(pair.cert).fingerprint256)
    expect((await call(secure, 'banco.teste', '/saldo')).status).toBe(201)
    expect(hosts).toEqual(['banco.teste'])
    expect(proxy.list()).toEqual([])
  })

  it('mostra como não lida a chamada de um aplicativo que recusa o certificado, uma vez por endereço', async () => {
    const { port } = await listen(echo, certificateFor('api.teste', server))
    const { proxy } = await start()
    for (let attempt = 0; attempt < 2; attempt++) await expect(tunnel(proxy, 'api.teste', port, server.cert)).rejects.toThrow()
    await expect.poll(() => proxy.list()).toMatchObject([{ method: 'CONNECT', url: `https://api.teste:${port}/`, status: null, error: expect.stringContaining('recusou o certificado') }])
  })

  it('um servidor com certificado inválido vira um erro na lista, e não uma resposta aceita', async () => {
    let reached = 0
    const { port } = await listen((_request, response) => (reached++, response.end('segredo')), certificateFor('api.teste', createAuthority()))
    const { proxy } = await start()
    const secure = await tunnel(proxy, 'api.teste', port, mine.cert)
    await expect(call(secure, 'api.teste', '/')).rejects.toThrow()
    expect(reached).toBe(0)
    expect(proxy.list()).toMatchObject([{ status: null, error: expect.stringContaining('certificado do servidor não é válido') }])
  })

  it('só escuta neste computador', async () => {
    const { proxy } = await start()
    const others = Object.values(networkInterfaces()).flat().filter((net) => net && !net.internal && net.family === 'IPv4')
    for (const { address } of others as { address: string }[]) {
      const socket = dial(proxy.port, address)
      await expect(once(socket, 'connect')).rejects.toThrow()
    }
    let closed = false
    ;(proxy as unknown as { accept(socket: unknown): void }).accept({ remoteAddress: '192.168.0.9', destroy: () => (closed = true) })
    expect(closed).toBe(true)
  })

  it('não responde a quem abre a porta dele como um site, nem dá voltas em si mesmo', async () => {
    const { proxy } = await start({ alias: (host) => host, chosen: () => true })
    const status = async (path: string) => {
      const outgoing = plainRequest({ port: proxy.port, host: '127.0.0.1', path })
      outgoing.end()
      return ((await once(outgoing, 'response')) as [IncomingMessage])[0].statusCode
    }
    expect(await status('/')).toBe(400)
    await expect(status(`http://127.0.0.1:${proxy.port}/`)).rejects.toThrow()
    expect(proxy.list()).toMatchObject([{ error: expect.stringContaining('próprio proxy') }])
  })

  it('lê HTTP sem criptografia só do endereço escolhido', async () => {
    const { port } = await listen(echo, null)
    const { proxy, hosts } = await start()
    const get = async (host: string) => {
      const outgoing = plainRequest({ port: proxy.port, host: '127.0.0.1', path: `http://${host}:${port}/lista`, headers: { Host: `${host}:${port}` } })
      outgoing.end()
      const [response] = (await once(outgoing, 'response')) as [IncomingMessage]
      response.resume()
      await once(response, 'end')
      return response.statusCode
    }
    expect([await get('api.teste'), await get('outro.teste')]).toEqual([201, 201])
    expect(hosts).toEqual(['api.teste', 'outro.teste'])
    expect(proxy.list().map(({ url }) => url)).toEqual([`http://api.teste:${port}/lista`])
  })

  it('sai pelo proxy da rede quando o computador usa um', async () => {
    const { port } = await listen(echo, certificateFor('api.teste', server))
    const asked: string[] = []
    const network = createPlain()
    network.on('connect', (request, socket: Socket) => {
      asked.push(request.url!)
      if (request.url!.startsWith('fechado')) return void socket.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n')
      const out = dial(port, '127.0.0.1', () => {
        socket.write('HTTP/1.1 200 OK\r\n\r\n')
        socket.pipe(out).pipe(socket)
      })
      out.on('error', () => socket.destroy())
      socket.on('error', () => out.destroy())
    })
    network.listen(0, '127.0.0.1')
    await once(network, 'listening')
    closing.push(() => network.close())
    const { proxy } = await start({ alias: undefined, chosen: () => true, route: async () => ({ host: '127.0.0.1', port: (network.address() as AddressInfo).port }) })
    expect((await call(await tunnel(proxy, 'api.teste', 443, mine.cert), 'api.teste', '/')).status).toBe(201)
    await expect(call(await tunnel(proxy, 'fechado.teste', 443, mine.cert), 'fechado.teste', '/')).rejects.toThrow()
    expect(asked).toEqual(['api.teste:443', 'fechado.teste:443'])
    expect(proxy.list().at(-1)!.error).toContain('pede uma autenticação')
  })

  it('guarda no máximo 500 chamadas e corta corpos grandes com aviso, sem cortar o que o aplicativo recebe', async () => {
    const big = 'a'.repeat(3 * 1024 * 1024)
    const { port } = await listen((request, response) => response.setHeader('content-type', 'text/plain').end(request.url === '/grande' ? big : 'ok'), null)
    const { proxy } = await start()
    const get = async (path: string) => {
      const response = await new Promise<IncomingMessage>((resolve, reject) => plainRequest({ port: proxy.port, host: '127.0.0.1', path: `http://api.teste:${port}${path}` }, resolve).on('error', reject).end())
      let size = 0
      for await (const part of response) size += (part as Buffer).length
      return size
    }
    expect(await get('/grande')).toBe(big.length)
    const large = proxy.detail(proxy.list()[0]!.id)!
    expect(large.responseBody).toHaveLength(64 * 1024)
    expect(large.responseCut).toBe(true)
    for (let round = 0; round < 10; round++) await Promise.all(Array.from({ length: 51 }, () => get('/')))
    expect(proxy.list()).toHaveLength(500)
    expect(proxy.detail(large.id)).toBeNull()
  })

  it('deixa um WebSocket passar e mostra só a abertura dele', async () => {
    const { api, port } = await listen(echo, null)
    api.on('upgrade', (_request, socket: Socket) => {
      socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n')
      socket.pipe(socket)
    })
    const { proxy } = await start()
    const outgoing = plainRequest({ port: proxy.port, host: '127.0.0.1', path: `http://api.teste:${port}/ao-vivo`, headers: { Connection: 'Upgrade', Upgrade: 'websocket' } })
    outgoing.end()
    const [, socket] = (await once(outgoing, 'upgrade')) as [IncomingMessage, Socket]
    const secret = randomBytes(8).toString('hex')
    socket.write(secret)
    expect(String((await once(socket, 'data'))[0])).toBe(secret)
    expect(proxy.list()).toMatchObject([{ status: 101, type: 'websocket' }])
    expect(JSON.stringify(proxy.detail(1))).not.toContain(secret)
    socket.destroy()
  })

  it('mostra como não lida a conexão que o aplicativo abre e fecha sem pedir nada, como faz quem confere o certificado depois', async () => {
    const { port } = await listen(echo, certificateFor('api.teste', server))
    const { proxy } = await start()
    const secure = await tunnel(proxy, 'api.teste', port, mine.cert)
    // O proxy já terminou a negociação dele.
    await new Promise((done) => setTimeout(done, 100))
    secure.destroy()
    await expect.poll(() => proxy.list()).toMatchObject([{ method: 'CONNECT', error: expect.stringContaining('sem fazer nenhuma chamada') }])
  })

  it('não culpa o aplicativo por uma conexão que o próprio proxy fechou', async () => {
    const { port } = await listen(echo, certificateFor('api.teste', server))
    const { proxy } = await start()
    const socket = dial(proxy.port, '127.0.0.1').on('error', () => {})
    socket.write(`CONNECT api.teste:${port} HTTP/1.1\r\n\r\n`)
    await once(socket, 'data')
    socket.write(Buffer.from([0x16, 3, 1]))
    const open = await tunnel(proxy, 'api.teste', port, mine.cert)
    open.on('error', () => {})
    proxy.drop('api.teste')
    await once(open, 'close')
    await new Promise((done) => setTimeout(done, 50))
    expect(proxy.list()).toEqual([])
  })

  it('uma resposta fora do padrão vira erro na lista, sem derrubar o aplicativo', async () => {
    const raw = createListener((socket) => socket.on('error', () => {}).end('HTTP/1.1 099 x\r\nContent-Length: 0\r\n\r\n'))
    raw.listen(0, '127.0.0.1')
    await once(raw, 'listening')
    closing.push(() => raw.close())
    const { proxy } = await start()
    const outgoing = plainRequest({ port: proxy.port, host: '127.0.0.1', path: `http://api.teste:${(raw.address() as AddressInfo).port}/` })
    outgoing.end()
    await expect(once(outgoing, 'response')).rejects.toThrow()
    expect(proxy.list()).toMatchObject([{ error: expect.stringContaining('fora do padrão') }])
  })

  it('um serviço deste computador só é alcançado pelo endereço de rede que a pessoa escolheu', async () => {
    const own = Object.values(networkInterfaces()).flat().find((net) => net && !net.internal && net.family === 'IPv4')?.address
    if (!own) return
    const service = createPlain(echo)
    service.listen(0, own)
    await once(service, 'listening')
    closing.push(() => (service.closeAllConnections(), service.close()))
    const { port } = service.address() as AddressInfo
    const status = async (proxy: AppProxy, host: string) => {
      const outgoing = plainRequest({ port: proxy.port, host: '127.0.0.1', path: `http://${host}/`, headers: { Host: host } })
      outgoing.end()
      const [response] = (await once(outgoing, 'response')) as [IncomingMessage]
      response.resume()
      return response.statusCode
    }
    const alias = (host: string) => host
    const closed = (await start({ alias, chosen: () => false })).proxy
    await expect(status(closed, `${own}:${port}`)).rejects.toThrow()
    await expect(status(closed, '169.254.169.254')).rejects.toThrow()
    expect(await status((await start({ alias, chosen: (host) => host === own })).proxy, `${own}:${port}`)).toBe(201)
  })

  it('a chamada que o aplicativo abandona enquanto a conexão ainda abre não fica pendente', async () => {
    const { proxy } = await start({ route: () => new Promise((done) => setTimeout(() => done(null), 400)) })
    const { port } = await listen(echo, null)
    const socket = dial(proxy.port, '127.0.0.1')
    socket.write(`GET http://api.teste:${port}/pedidos HTTP/1.1\r\nHost: api.teste\r\n\r\n`)
    await until(() => expect(proxy.list()).toHaveLength(1))
    socket.destroy()
    await until(() => expect(proxy.list()[0]).toMatchObject({ error: 'O aplicativo desistiu da chamada.', status: null, durationMs: expect.any(Number) }))
  })

  it('explica em português a resposta que se perde e guarda o que chegou, na codificação do servidor', async () => {
    const api = createListener((socket) => {
      socket.on('error', () => {})
      socket.once('data', (asked) => {
        const path = asked.toString().split(' ')[1]
        if (path === '/derruba') socket.destroy()
        if (path === '/cortada') {
          socket.write('HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 100\r\n\r\n{"total":')
          setTimeout(() => socket.destroy(), 50)
        }
        if (path === '/antiga') socket.end(Buffer.from('HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=iso-8859-1\r\nConnection: close\r\n\r\npromoção', 'latin1'))
      })
    }).listen(0, '127.0.0.1')
    await once(api, 'listening')
    closing.push(() => api.close())
    const { proxy } = await start()
    const ask = async (path: string) => {
      const socket = dial(proxy.port, '127.0.0.1').on('error', () => {}).resume()
      socket.write(`GET http://api.teste:${(api.address() as AddressInfo).port}${path} HTTP/1.1\r\nHost: api.teste\r\nConnection: close\r\n\r\n`)
      const seen = () => proxy.list().find(({ url }) => url.endsWith(path))
      await until(() => expect(seen()).toBeDefined())
      return () => proxy.detail(seen()!.id)!
    }
    const lost = 'O servidor fechou a conexão antes de terminar a resposta.'
    const [dropped, cut, old, waiting] = [await ask('/derruba'), await ask('/cortada'), await ask('/antiga'), await ask('/lenta')]
    await until(() => expect(dropped().error).toBe(lost))
    await until(() => expect(cut()).toMatchObject({ status: 200, error: lost, responseBody: '{"total":', responseCut: true }))
    await until(() => expect(old()).toMatchObject({ error: null, responseBody: 'promoção' }))
    proxy.close()
    await until(() => expect(waiting().error).toBe('A captura terminou antes da resposta.'))
  })

  it('o trecho guardado de uma resposta grande não segura o resto na memória', async () => {
    const big = gzipSync('a'.repeat(7 * 1024 * 1024))
    const { port } = await listen((_request, response) => response.writeHead(200, { 'content-type': 'text/plain', 'content-encoding': 'gzip' }).end(big), null)
    const { proxy } = await start()
    const used = () => {
      const { heapUsed, external } = process.memoryUsage()
      return heapUsed + external
    }
    const before = used()
    for (let round = 0; round < 60; round++) {
      const response = await new Promise<IncomingMessage>((resolve, reject) => plainRequest({ port: proxy.port, host: '127.0.0.1', path: `http://api.teste:${port}/` }, resolve).on('error', reject).end())
      response.resume()
      await once(response, 'end')
    }
    expect(proxy.list()).toHaveLength(60)
    // Sessenta textos inteiros passariam de 400 MB. O lixo ainda não recolhido fica bem abaixo disso.
    await expect.poll(() => used() - before, { timeout: 5000 }).toBeLessThan(250 * 1024 * 1024)
  })
})

describe('rede do celular', () => {
  /** Um celular em que `hold` segura o comando escolhido até ser solto. */
  const phone = (hold: RegExp) => {
    const at = { proxy: 'antigo:3128', reached: () => {}, free: () => {} }
    const reached = new Promise<void>((done) => (at.reached = done))
    const freed = new Promise<void>((done) => (at.free = done))
    const run = async (args: string[]) => {
      const line = args.join(' ')
      if (hold.test(line)) {
        at.reached()
        await freed
      }
      if (/reverse tcp:0/.test(line)) return '41000'
      const [, value] = /put global http_proxy (\S+)/.exec(line) ?? []
      if (value) at.proxy = value
      return /get global http_proxy/.test(line) ? at.proxy : ''
    }
    return { at, reached, adb: { run } as unknown as Adb }
  }

  it.each([/reverse tcp:0/, /get global http_proxy/, /put global http_proxy 127/])('terminar enquanto ela liga desfaz tudo (%s)', async (hold) => {
    const { at, reached, adb } = phone(hold)
    const record = join(mkdtempSync(join(tmpdir(), 'sentinel-rede-')), 'rede.json')
    const network = new AppNetwork({ authority: new Authority({ get: () => null, set: () => {} }), record, hosts: () => [], route: async () => null, trusted: () => [], onState: () => {}, onCalls: () => {} })
    const started = network.start(adb, 'aparelho', 'exemplo.loja', false).then(() => 'ligada', (error: Error) => error.message)
    await reached
    const stopped = network.stop()
    at.free()
    await stopped
    expect(await started).toContain('interrompida')
    expect(at.proxy).toBe('antigo:3128')
    expect(network.pending('aparelho')).toBe(false)
    expect(network.state.step).not.toBe('ligada')
  })
})
