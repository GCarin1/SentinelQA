import { createServer, request as httpRequest, type IncomingHttpHeaders, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { connect as dial, createServer as createListener, isIP, type AddressInfo, type Socket } from 'node:net'
import { lookup } from 'node:dns/promises'
import { networkInterfaces } from 'node:os'
import { Duplex } from 'node:stream'
import { connect as secureDial, createSecureContext, TLSSocket, type SecureContext } from 'node:tls'
import * as zlib from 'node:zlib'
import type { NetworkDetail, NetworkEntry } from '../../shared/types'
import { MAX_BODY, MAX_ENTRIES } from '../browsers/port'
import { certificateFor, type Pair } from './certificate'

/** Bytes guardados de cada corpo antes de abrir a compressão. O que passa disso segue para o aplicativo, e só não é anotado. */
const MAX_HELD = 1024 * 1024
const HANDSHAKE = 15_000
const MAX_SOCKETS = 1000

export interface ProxyOptions {
  authority: () => Pair
  /** Endereço que a pessoa escolheu ler. */
  chosen: (host: string) => boolean
  /** Proxy que este computador usa para chegar ao endereço, ou null para ir direto. */
  route: (url: string) => Promise<{ host: string; port: number } | null>
  /** Autoridades em que este computador confia. */
  trusted: () => string[]
  /** Nome que só existe dentro do celular, como o do computador visto pelo emulador. */
  alias?: (host: string) => string
  onHost: (host: string) => void
  onChange: () => void
}

/** Endereços de um nome, sem prender a chamada quando só o proxy da rede sabe a resposta. */
const resolve = (host: string) => Promise.race([lookup(host, { all: true }).catch(() => []), new Promise<{ address: string }[]>((done) => setTimeout(done, 2000, []).unref())])

const OWN = 'O celular não acessa este computador por aqui. Se a API roda nele, marque o endereço dela na lista.'

type Target = { host: string; port: number; secure: boolean }

function parseTarget(authority: string, fallback: number): { host: string; port: number } | null {
  const [, six, name, port] = /^(?:\[([0-9a-f:.]+)\]|([^\s:/@[\]]+))(?::(\d{1,5}))?$/i.exec(authority) ?? []
  const host = (six ?? name)?.toLowerCase()
  const number = port ? Number(port) : fallback
  return host && number > 0 && number < 65536 ? { host, port: number } : null
}

/** Todo endereço que chega a este computador sem sair dele. */
const isLocal = (host: string) => /^(127\.|0\.|0*$|localhost\.?$|::1?$|::ffff:(127|0)\.|::ffff:7f)/i.test(host) || /\.localhost\.?$/i.test(host)

/** Endereços deste computador na rede, e os de ligação direta, como o de metadados de uma máquina virtual. */
const isOwn = (address: string) => {
  const plain = address.replace(/^::ffff:/i, '').toLowerCase()
  return /^169\.254\./.test(plain) || /^fe[89ab][0-9a-f]:/.test(plain) || Object.values(networkInterfaces()).some((list) => list?.some((item) => item.address.toLowerCase() === plain))
}

const originOf = ({ host, port, secure }: Target) => {
  const name = isIP(host) === 6 ? `[${host}]` : host
  return `${secure ? 'https' : 'http'}://${name}${port === (secure ? 443 : 80) ? '' : `:${port}`}`
}

/** O tipo que os filtros do navegador entendem, pelo conteúdo da resposta. */
function kindOf(type: string): string {
  if (/^image\//i.test(type)) return 'image'
  if (/^(audio|video)\//i.test(type)) return 'media'
  if (/font/i.test(type)) return 'font'
  if (/javascript/i.test(type)) return 'script'
  if (/^text\/css/i.test(type)) return 'stylesheet'
  return 'fetch'
}

const flat = (headers: IncomingHttpHeaders): Record<string, string> =>
  Object.fromEntries(Object.entries(headers).map(([name, value]) => [name, Array.isArray(value) ? value.join('\n') : (value ?? '')]))

/** O começo de um corpo, sem segurar o que passa por ele. */
class Held {
  private parts: Buffer[] = []
  private size = 0
  private over = false

  add(part: Buffer): void {
    const room = MAX_HELD - this.size
    if (part.length > room) this.over = true
    if (room <= 0) return
    this.parts.push(room < part.length ? part.subarray(0, room) : part)
    this.size += Math.min(room, part.length)
  }

  /** Texto do corpo, ou uma frase entre colchetes quando não é texto. */
  read(headers: IncomingHttpHeaders): { text: string | null; cut: boolean } {
    if (!this.size) return { text: null, cut: false }
    let body: Buffer = Buffer.concat(this.parts)
    // Um corpo cortado ainda abre até onde chegou.
    const flush = { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: 8 * MAX_HELD }
    try {
      for (const coding of String(headers['content-encoding'] ?? '').toLowerCase().split(',').map((part) => part.trim()).reverse()) {
        if (coding === 'gzip' || coding === 'x-gzip') body = zlib.gunzipSync(body, flush)
        else if (coding === 'deflate') body = zlib.inflateSync(body, flush)
        else if (coding === 'br') body = zlib.brotliDecompressSync(body, { finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH, maxOutputLength: 8 * MAX_HELD })
        else if (coding && coding !== 'identity') return { text: `[corpo em ${coding}, não aberto]`, cut: false }
      }
    } catch {
      return { text: '[corpo comprimido que não pôde ser aberto]', cut: false }
    }
    const type = String(headers['content-type'] ?? '')
    if (/^(image|audio|video|font)\/|octet-stream|protobuf|zip|pdf/i.test(type) || body.subarray(0, 1024).includes(0)) return { text: `[conteúdo binário: ${type || 'sem tipo'}]`, cut: false }
    const text = decoded(body, type)
    // Um pedaço de um texto segura o texto inteiro na memória: guarda uma cópia.
    return { text: text.length > MAX_BODY ? Buffer.from(text.slice(0, MAX_BODY)).toString() : text, cut: this.over || text.length > MAX_BODY }
  }
}

function decoded(body: Buffer, type: string): string {
  const [, charset = 'utf-8'] = /charset=["']?([\w-]+)/i.exec(type) ?? []
  try {
    return new TextDecoder(charset, { ignoreBOM: true }).decode(body)
  } catch {
    return body.toString('utf8')
  }
}

/** O primeiro proxy da resposta do Chromium, como em `PROXY proxy.rede:8080; DIRECT`. */
export function proxyOf(answer: string): { host: string; port: number } | null {
  const [, kind, address = ''] = /^\s*(\w+)\s*([^;\s]*)/.exec(answer) ?? []
  return kind === 'PROXY' ? parseTarget(address, 80) : null
}

/** O motivo de o servidor não ter respondido, como a pessoa precisa ler. */
export function serverProblem(error: NodeJS.ErrnoException): string {
  const code = error.code ?? ''
  if (/CERT|SELF_SIGNED|UNABLE_TO|ISSUER/.test(code)) return `O certificado do servidor não é válido neste computador (${code}).`
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'O endereço não foi encontrado a partir deste computador.'
  if (code === 'ECONNREFUSED') return 'O servidor recusou a conexão.'
  if (code === 'ECONNRESET' || code === 'EPIPE') return 'O servidor fechou a conexão antes de terminar a resposta.'
  if (code === 'ETIMEDOUT') return 'O servidor não respondeu a tempo.'
  return error.message || code
}

const ENDED = 'A captura terminou antes da resposta.'

/**
 * Proxy do celular, dentro do SentinelQA e só para este computador. Abre os endereços escolhidos com o certificado
 * próprio, anota a chamada e a repassa. O restante passa fechado, sem ser lido. Nada vai para o disco.
 */
export class AppProxy {
  private calls: NetworkDetail[] = []
  private next = 1
  private listener = createListener((socket) => this.accept(socket))
  private http: Server
  private closed = false
  private sockets = new Set<Duplex>()
  /** Conexões do celular, por endereço pedido. */
  private opened = new Map<Duplex, string>()
  private contexts = new Map<string, SecureContext>()
  private targets = new WeakMap<Duplex, Target>()
  /** Conexões em que o aplicativo já fez uma chamada. */
  private asked = new WeakSet<Duplex>()
  /** Conexões que o próprio proxy fechou: não dizem nada sobre o aplicativo. */
  private dropped = new WeakSet<Duplex>()
  port = 0

  constructor(private options: ProxyOptions) {
    // Nunca escuta em uma porta: recebe só as conexões que `accept` já conferiu.
    this.http = createServer({ requestTimeout: 0, headersTimeout: 30_000 }, (request, response) => void this.forward(request, response))
    this.http.on('connect', (request: IncomingMessage, socket: Duplex, head: Buffer) => void this.tunnel(request, socket, head))
    this.http.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => void this.upgrade(request, socket, head))
    this.http.on('clientError', (_error, socket) => socket.destroy())
  }

  async open(): Promise<number> {
    await new Promise<void>((resolve, reject) => {
      this.listener.once('error', reject)
      this.listener.listen(0, '127.0.0.1', resolve)
    })
    this.port = (this.listener.address() as AddressInfo).port
    return this.port
  }

  close(): void {
    this.closed = true
    this.listener.close()
    for (const socket of this.sockets) this.cut(socket)
    this.http.close()
  }

  list(): NetworkEntry[] {
    return this.calls.map(({ requestHeaders: _a, requestBody: _b, responseHeaders: _c, responseBody: _d, ...entry }) => entry)
  }

  detail(id: number): NetworkDetail | null {
    return this.calls.find((call) => call.id === id) ?? null
  }

  clear(): void {
    this.calls = []
    this.options.onChange()
  }

  /** Fecha as conexões com o endereço. O aplicativo abre outras, já com a escolha nova. */
  drop(host: string): void {
    for (const [socket, name] of this.opened) if (name === host) this.cut(socket)
  }

  private cut(socket: Duplex): void {
    this.dropped.add(socket)
    socket.destroy()
  }

  private keep<T extends Duplex>(socket: T): T {
    this.sockets.add(socket)
    socket.once('close', () => this.sockets.delete(socket))
    socket.on('error', () => socket.destroy())
    return socket
  }

  private accept(socket: Socket): void {
    if (!/^(::ffff:)?127\./.test(socket.remoteAddress ?? '')) return void socket.destroy()
    // Um aplicativo com defeito não pode ocupar o computador inteiro.
    if (this.sockets.size >= MAX_SOCKETS) return void socket.destroy()
    this.keep(socket)
    socket.setTimeout(HANDSHAKE, () => socket.destroy())
    this.http.emit('connection', socket)
  }

  private note(method: string, url: string, patch: Partial<NetworkDetail> = {}): NetworkDetail {
    const call: NetworkDetail = {
      id: this.next++, method, url, type: 'fetch', status: null, statusText: '', error: null, startedAt: new Date().toISOString(), durationMs: null,
      requestHeaders: {}, requestBody: null, responseHeaders: {}, responseBody: null, ...patch,
    }
    this.calls.push(call)
    if (this.calls.length > MAX_ENTRIES) this.calls.shift()
    this.options.onChange()
    return call
  }

  private unread(target: Target, reason: string): void {
    // O aplicativo tenta de novo várias vezes: uma linha por endereço basta.
    const url = `${originOf(target)}/`
    if (this.calls.findLast((call) => call.url === url)?.error !== reason) this.note('CONNECT', url, { error: reason, durationMs: 0 })
  }

  /** Conexão até o servidor, passando pelo proxy deste computador quando há um. */
  private async reach({ host, port, secure }: Target): Promise<Socket> {
    const name = this.options.alias?.(host) ?? host
    if (port === this.port && isLocal(name)) throw new Error('O celular chamou o próprio proxy.')
    // Os serviços deste computador não são do celular. No emulador, `alias` já traduziu o endereço que os alcança.
    if (name === host && isLocal(host)) throw new Error(OWN)
    const proxy = await this.options.route(originOf({ host: name, port, secure }))
    // Escolher o endereço é o que libera um serviço deste computador, como uma API em desenvolvimento.
    const blocked = (address: string) => isLocal(address) || (isOwn(address) && !this.options.chosen(host))
    const direct = name === host
    if (direct && isIP(host) && blocked(host)) throw new Error(OWN)
    // Pelo proxy da rede, o endereço final não aparece na conexão: confere antes.
    if (direct && proxy && !isIP(host) && (await resolve(host)).some(({ address }) => blocked(address))) throw new Error(OWN)
    const socket = this.keep(dial(proxy ?? { host: name, port }))
    await new Promise<void>((resolve, reject) => {
      socket.once('error', reject).once('close', () => reject(new Error('A conexão foi fechada antes de abrir.')))
      socket.setTimeout(30_000, () => socket.destroy(Object.assign(new Error('Tempo esgotado.'), { code: 'ETIMEDOUT' })))
      const ready = () => {
        socket.setTimeout(0)
        resolve()
      }
      socket.once('connect', () => {
        // Um nome também pode levar a este computador.
        if (!proxy && direct && blocked(socket.remoteAddress ?? '')) return void socket.destroy(new Error(OWN))
        if (!proxy) return ready()
        const authority = `${isIP(name) === 6 ? `[${name}]` : name}:${port}`
        socket.write(`CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n\r\n`)
        let answer = Buffer.alloc(0)
        const read = (part: Buffer) => {
          answer = Buffer.concat([answer, part])
          const end = answer.indexOf('\r\n\r\n')
          if (end < 0) return answer.length > 16_384 ? socket.destroy(new Error('O proxy da rede respondeu algo inesperado.')) : undefined
          socket.off('data', read)
          socket.pause()
          const status = Number(/^HTTP\/1\.\d (\d{3})/.exec(answer.toString('latin1'))?.[1])
          if (status !== 200) return socket.destroy(new Error(status === 407 ? 'O proxy da rede pede uma autenticação que o SentinelQA ainda não faz para aplicativos.' : `O proxy da rede recusou o endereço (${status || 'sem status'}).`))
          if (answer.length > end + 4) socket.unshift(answer.subarray(end + 4))
          ready()
        }
        socket.on('data', read)
      })
    })
    return socket
  }

  private async tunnel(request: IncomingMessage, socket: Duplex, head: Buffer): Promise<void> {
    this.keep(socket)
    ;(socket as Socket).setTimeout?.(0)
    const found = parseTarget(request.url ?? '', 443)
    // Dentro de uma conexão já aberta, outro CONNECT não faz sentido.
    if (!found || this.targets.has(request.socket)) return void socket.end('HTTP/1.1 400 Bad Request\r\n\r\n')
    this.opened.set(socket, found.host)
    socket.once('close', () => this.opened.delete(socket))
    this.options.onHost(found.host)
    if (this.options.chosen(found.host)) {
      socket.write('HTTP/1.1 200 OK\r\n\r\n')
      return this.read(found, socket, head)
    }
    try {
      const server = await this.reach({ ...found, secure: true })
      if (socket.destroyed) return void server.destroy()
      socket.write('HTTP/1.1 200 OK\r\n\r\n')
      if (head.length) server.write(head)
      join(socket, server)
    } catch {
      socket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n')
    }
  }

  /** Abre a conexão de um endereço escolhido e entrega as chamadas dela ao mesmo servidor HTTP. */
  private read(found: { host: string; port: number }, socket: Duplex, head: Buffer): void {
    if (head.length) socket.unshift(head)
    socket.once('readable', () => {
      const first = socket.read() as Buffer | null
      if (!first) return void socket.destroy()
      socket.unshift(first)
      if (first[0] !== 0x16) {
        this.targets.set(socket, { ...found, secure: false })
        return void this.http.emit('connection', socket)
      }
      const target = { ...found, secure: true }
      let context: SecureContext
      try {
        context = this.context(found.host)
      } catch (error) {
        this.unread(target, (error as Error).message)
        return void socket.destroy()
      }
      const secure = this.keep(new TLSSocket(socket as Socket, { isServer: true, secureContext: context, ALPNProtocols: ['http/1.1'] }))
      let done = false
      const refused = () => {
        if (done) return
        done = true
        clearTimeout(timer)
        if (this.dropped.has(socket) || this.dropped.has(secure)) return
        this.unread(target, 'O aplicativo recusou o certificado do SentinelQA. Ele não foi preparado para a leitura ou só aceita o certificado do próprio servidor.')
        socket.destroy()
      }
      const timer = setTimeout(refused, HANDSHAKE)
      secure.once('error', refused).once('close', refused)
      socket.once('close', refused)
      secure.once('secure', () => {
        done = true
        clearTimeout(timer)
        this.targets.set(secure, target)
        // Alguns aplicativos só conferem o certificado depois de abrir a conexão, e a fecham sem pedir nada.
        secure.once('close', () => {
          const known = this.calls.some(({ url, method }) => method !== 'CONNECT' && url.startsWith(`${originOf(target)}/`))
          if (known || this.asked.has(secure) || this.dropped.has(secure) || this.dropped.has(socket)) return
          this.unread(target, 'O aplicativo abriu a conexão e a fechou sem fazer nenhuma chamada. Ele pode aceitar só o certificado do próprio servidor.')
        })
        this.http.emit('connection', secure)
      })
    })
  }

  private context(host: string): SecureContext {
    const known = this.contexts.get(host)
    if (known) return known
    const context = createSecureContext(certificateFor(host, this.options.authority()))
    this.contexts.set(host, context)
    return context
  }

  /** De onde a chamada veio e para onde vai. Sem destino, alguém abriu a porta do proxy como se fosse um site. */
  private destination(request: IncomingMessage): { target: Target; path: string; read: boolean } | null {
    this.asked.add(request.socket)
    request.socket.setTimeout(0)
    const opened = this.targets.get(request.socket)
    if (opened) return request.url?.startsWith('/') || request.url === '*' ? { target: opened, path: request.url, read: true } : null
    const [, authority, path] = /^http:\/\/([^/?#]+)([^#]*)/i.exec(request.url ?? '') ?? []
    const found = authority && parseTarget(authority, 80)
    if (!found) return null
    this.options.onHost(found.host)
    return { target: { ...found, secure: false }, path: path?.startsWith('/') ? path : `/${path ?? ''}`, read: this.options.chosen(found.host) }
  }

  private async ask(request: IncomingMessage, target: Target, path: string): Promise<ReturnType<typeof httpRequest>> {
    const socket = await this.reach(target)
    // Os cabeçalhos seguem na ordem e na forma em que o aplicativo os escreveu.
    const headers: string[] = []
    for (let at = 0; at < request.rawHeaders.length; at += 2) if (!/^proxy-(connection|authorization)$/i.test(request.rawHeaders[at]!)) headers.push(request.rawHeaders[at]!, request.rawHeaders[at + 1]!)
    const options = { method: request.method, path, headers, setHost: false }
    if (!target.secure) return httpRequest({ ...options, createConnection: () => socket })
    const servername = isIP(target.host) ? '' : target.host
    return httpsRequest({ ...options, createConnection: () => this.keep(secureDial({ socket: between(socket), host: target.host, servername, ca: this.options.trusted(), ALPNProtocols: ['http/1.1'] })) })
  }

  private async forward(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const to = this.destination(request)
    if (!to) return void response.writeHead(400, { connection: 'close' }).end()
    const started = performance.now()
    const call = to.read ? this.note(request.method ?? 'GET', originOf(to.target) + to.path, { requestHeaders: flat(request.headers) }) : null
    const [sent, received] = [new Held(), new Held()]
    const finish = (patch: Partial<NetworkDetail>) => {
      if (!call || call.durationMs !== null) return
      const body = sent.read(request.headers)
      Object.assign(call, { requestBody: body.text, ...(body.cut && { requestCut: true }), durationMs: Math.round(performance.now() - started) }, patch)
      this.options.onChange()
    }
    const fail = (error: Error) => {
      // O pedaço que já chegou ajuda a entender o corte.
      const body = call && received.read(call.responseHeaders)
      finish({ error: this.closed ? ENDED : serverProblem(error), ...(body?.text && { responseBody: body.text, responseCut: true }) })
      // O aplicativo vê uma falha de rede, como veria sem o SentinelQA no meio.
      request.socket.destroy()
    }
    let outgoing: ReturnType<typeof httpRequest> | null = null
    // Antes de procurar o servidor: o aplicativo pode desistir enquanto a conexão ainda abre.
    response.on('close', () => {
      if (response.writableFinished) return
      finish({ error: this.closed ? ENDED : 'O aplicativo desistiu da chamada.' })
      outgoing?.destroy()
    })
    try {
      outgoing = await this.ask(request, to.target, to.path)
      outgoing.on('error', fail)
      if (response.destroyed) return void outgoing.destroy()
      outgoing.on('response', (incoming) => {
        if (call) {
          Object.assign(call, { status: incoming.statusCode, statusText: incoming.statusMessage, responseHeaders: flat(incoming.headers), type: kindOf(String(incoming.headers['content-type'] ?? '')) })
          this.options.onChange()
        }
        try {
          response.writeHead(incoming.statusCode!, incoming.statusMessage, incoming.rawHeaders)
        } catch {
          incoming.destroy()
          return fail(new Error('O servidor respondeu algo fora do padrão HTTP.'))
        }
        incoming.on('data', (part: Buffer) => received.add(part))
        incoming.on('error', fail)
        incoming.on('end', () => {
          // Uma conexão por chamada: ninguém a reaproveita depois.
          incoming.socket.destroy()
          const body = received.read(incoming.headers)
          finish({ responseBody: body.text, ...(body.cut && { responseCut: true }) })
        })
        incoming.pipe(response)
      })
      request.on('data', (part: Buffer) => sent.add(part))
      request.pipe(outgoing)
    } catch (error) {
      fail(error as Error)
    }
  }

  /** WebSocket: aparece na lista e segue aberto, sem leitura do conteúdo. */
  private async upgrade(request: IncomingMessage, socket: Duplex, head: Buffer): Promise<void> {
    const to = this.destination(request)
    if (!to) return void socket.destroy()
    const started = performance.now()
    const call = to.read ? this.note(request.method ?? 'GET', originOf(to.target) + to.path, { type: 'websocket', requestHeaders: flat(request.headers) }) : null
    const finish = (patch: Partial<NetworkDetail>) => {
      if (!call || call.durationMs !== null) return
      Object.assign(call, { durationMs: Math.round(performance.now() - started) }, patch)
      this.options.onChange()
    }
    try {
      const outgoing = await this.ask(request, to.target, to.path)
      const answer = (incoming: IncomingMessage) => {
        const lines = [`HTTP/1.1 ${incoming.statusCode} ${incoming.statusMessage}`]
        for (let at = 0; at < incoming.rawHeaders.length; at += 2) lines.push(`${incoming.rawHeaders[at]}: ${incoming.rawHeaders[at + 1]}`)
        socket.write(`${lines.join('\r\n')}\r\n\r\n`, 'latin1')
        finish({ status: incoming.statusCode ?? null, statusText: incoming.statusMessage ?? '', responseHeaders: flat(incoming.headers) })
      }
      outgoing.on('error', (error) => {
        finish({ error: serverProblem(error) })
        socket.destroy()
      })
      outgoing.on('upgrade', (incoming, server, rest) => {
        answer(incoming)
        if (rest.length) socket.write(rest)
        if (head.length) server.write(head)
        join(socket, server)
      })
      // Recusa: a resposta segue sem o corpo dividido em partes, que já foi desfeito aqui.
      outgoing.on('response', (incoming) => {
        finish({ status: incoming.statusCode ?? null, statusText: incoming.statusMessage ?? '', responseHeaders: flat(incoming.headers) })
        incoming.resume()
        socket.end(`HTTP/1.1 ${incoming.statusCode} ${incoming.statusMessage}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`, 'latin1')
      })
      outgoing.end()
    } catch (error) {
      finish({ error: serverProblem(error as Error) })
      socket.destroy()
    }
  }
}

/**
 * A mesma conexão, vista como um fluxo comum. No Electron, negociar o HTTPS direto sobre uma conexão já aberta
 * derruba algumas delas logo no começo, e a chamada se perderia.
 */
function between(socket: Socket): Duplex {
  const stream = new Duplex({
    read: () => void socket.resume(),
    write: (part, encoding, done) => void socket.write(part, encoding, done),
    final: (done) => void socket.end(done),
    destroy: (error, done) => (socket.destroy(), done(error)),
  })
  socket.on('data', (part: Buffer) => stream.push(part) || socket.pause())
  socket.once('end', () => stream.push(null))
  socket.once('error', (error) => stream.destroy(error))
  socket.once('close', () => stream.destroy())
  return stream
}

/** Liga as duas pontas. Quando uma fecha, a outra fecha também. */
function join(one: Duplex, other: Duplex): void {
  one.pipe(other).pipe(one)
  one.once('close', () => other.destroy())
  other.once('close', () => one.destroy())
}
