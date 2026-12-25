import { once } from 'node:events'
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { connect as dial, type AddressInfo } from 'node:net'
import { join } from 'node:path'
import { connect } from 'node:tls'
import { unzipSync } from 'fflate'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { certificateFor, createAuthority } from '../src/main/android/certificate'
import type { Bug } from '../src/shared/types'
import { TestApp } from './app'
import { FakeAndroid } from './fake-android'

const phone = new FakeAndroid()
const sentinel = new TestApp('return { title: "Pedido", description: "Texto", severity: "alta" }')
const system = createAuthority()
const received: string[] = []
const server = createServer(certificateFor('10.0.2.2', system), (request, response) => {
  let body = ''
  request.on('data', (part) => (body += part))
  request.on('end', () => {
    received.push(`${request.method} ${request.url} ${body}`)
    response.writeHead(request.url === '/v1/pedidos' ? 500 : 200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ de: 'servidor', caminho: request.url }))
  })
})
/** Uma chave privada, como texto ou em base64. */
const KEY = /PRIVATE KEY|UFJJVkFURS|BSSVZBVEU|QUklWQVRF/
let port = 0
let ui: TestApp['ui']
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const panel = (name = 'Chamadas de API') => ui.getByRole('complementary', { name, exact: true })
const until = (check: () => unknown) => vi.waitFor(check, { timeout: 12_000, interval: 100 })
const api = <T>(name: string, ...args: unknown[]) => ui.evaluate(([key, list]) => (window as any).sentinel[key as string](...(list as unknown[])), [name, args] as const) as Promise<T>

/** O que o aplicativo de teste faz no celular: pede o túnel, negocia o HTTPS e chama a API. `ca` são as autoridades em que ele confia. */
async function call(path: string, body: string, ca: string): Promise<string> {
  const socket = dial(phone.reversed, '127.0.0.1')
  try {
    socket.write(`CONNECT 10.0.2.2:${port} HTTP/1.1\r\nHost: 10.0.2.2:${port}\r\n\r\n`)
    const [answer] = (await once(socket, 'data')) as [Buffer]
    if (!answer.toString().includes(' 200 ')) return answer.toString().split('\r\n')[0]!
    const secure = connect({ socket, host: '10.0.2.2', ca })
    await once(secure, 'secureConnect')
    secure.write(`POST ${path} HTTP/1.1\r\nHost: 10.0.2.2:${port}\r\nAuthorization: Bearer token-da-sessao\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`)
    let text = ''
    for await (const part of secure) text += part
    return text
  } catch (error) {
    return (error as NodeJS.ErrnoException).code ?? (error as Error).message
  } finally {
    socket.destroy()
  }
}
const start = async () => {
  await panel().getByRole('button', { name: /^Começar/ }).click()
  await panel().getByText(/^Lendo desde/).waitFor({ timeout: 15_000 })
}
/** Todos os arquivos que o SentinelQA escreveu, como texto. */
const written = () =>
  readdirSync(sentinel.dir, { recursive: true })
    .map((name) => join(sentinel.dir, String(name)))
    .filter((file) => statSync(file, { throwIfNoEntry: false })?.isFile() && !/Singleton/.test(file))
    .map((file) => {
      try {
        return readFileSync(file, 'latin1')
      } catch {
        // O Chromium apaga arquivos do cache enquanto a lista é lida.
        return ''
      }
    })
    .join('\n')

beforeAll(async () => {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  port = (server.address() as AddressInfo).port
  await phone.start()
  phone.proxy = 'proxy.antigo:3128'
  // O emulador do SentinelQA, já instalado, com o programa de mentira.
  const folder = join(sentinel.dir, 'local', 'SentinelQA-emulador')
  mkdirSync(join(folder, 'emulator'), { recursive: true })
  writeFileSync(join(folder, 'emulator', 'emulator'), phone.emulatorProgram, { mode: 0o755 })
  writeFileSync(join(folder, 'instalado.txt'), 'a4405349d8a9c52136ab7861e5331dc40e85574bd91cb8889a298a2ff4c52e26\n0455f853dcaf23e89b44f810e4b6391e8ef356326ec0e6c25b7f3f9de9ff5659')
  writeFileSync(join(sentinel.dir, 'autoridade.pem'), system.cert)
  vi.stubEnv('SENTINELQA_ADB', phone.adb)
  vi.stubEnv('LOCALAPPDATA', join(sentinel.dir, 'local'))
  vi.stubEnv('NODE_EXTRA_CA_CERTS', join(sentinel.dir, 'autoridade.pem'))
  phone.booted = true
  await sentinel.launch()
  ui = sentinel.ui
  await button('Aplicativo').click()
  await button('Ligar o emulador').click()
  await button('exemplo.loja').click({ timeout: 20_000 })
  await sentinel.menu('Analisar', 'Ver APIs')
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  vi.unstubAllEnvs()
  await sentinel.app?.close()
  phone.stop()
  server.close()
}, 20_000)

it('no emulador, prepara o certificado e mostra os endereços antes de ler', async () => {
  await sentinel.uiShot('apis-inicio')
  await start()
  expect(phone.trusted).toBe(true)
  expect(phone.authority).toContain('BEGIN CERTIFICATE')
  expect(phone.authority).not.toContain('PRIVATE')
  expect(phone.proxy).toBe('127.0.0.1:41000')
  // Sem escolha, o aplicativo fala direto com o servidor: só o certificado dele é aceito.
  expect(await call('/v1/login', '{}', system.cert)).toContain('"caminho":"/v1/login"')
  await panel().getByLabel(/10\.0\.2\.2/).waitFor()
  expect(await api('androidRequest', 1)).toBeNull()
  await sentinel.uiShot('apis-enderecos')
}, 30_000)

it('o endereço escolhido passa a mostrar corpo e resposta, com os filtros do navegador', async () => {
  await panel().getByLabel(/10\.0\.2\.2/).click()
  await until(() => api<{ appHosts: object }>('getSettings').then(({ appHosts }) => expect(appHosts).toEqual({ 'exemplo.loja': ['10.0.2.2'] })))
  expect(await call('/v1/pedidos', '{"pedido":7,"senha":"segredo-do-pedido"}', phone.authority)).toContain('500 Internal Server Error')
  expect(await call('/v1/itens', '{"item":1}', phone.authority)).toContain('200 OK')
  expect(received.at(-1)).toBe('POST /v1/itens {"item":1}')
  await panel().getByRole('button', { name: /^Chamadas/ }).click()
  await panel().getByRole('cell', { name: /v1\/itens/ }).waitFor()
  await panel().getByLabel('Status').selectOption('falha')
  await until(async () => expect(await panel().getByRole('row').count()).toBe(1))
  await sentinel.uiShot('apis-lista')
  await panel().getByRole('cell', { name: /v1\/pedidos/ }).click()
  const detail = panel('Chamada de API')
  await detail.getByText('segredo-do-pedido').waitFor()
  await detail.getByText('"caminho": "/v1/pedidos"').waitFor()
  expect(await detail.getByRole('button', { name: 'Simular' }).count()).toBe(0)
  await sentinel.uiShot('apis-detalhe')
}, 30_000)

it('o relato leva só a chamada escolhida, mascarada ao sair', async () => {
  expect(written()).not.toContain('segredo-do-pedido')
  await button('Relatar requisição').click()
  const report = ui.locator('.report', { has: ui.getByRole('heading', { name: 'Novo bug' }) })
  await report.getByText('Chamadas de API no relato (1 de 2)').waitFor()
  await sentinel.uiShot('apis-relato')
  expect(written()).not.toContain('segredo-do-pedido')
  await button('Salvar bug').click()
  await ui.getByText('Bug 1 salvo.').waitFor()
  const [bug] = await api<Bug[]>('listBugs')
  expect(bug!.evidence.apis!.map(({ url }) => url)).toEqual([`https://10.0.2.2:${port}/v1/pedidos`])
  await button('Bugs').click()
  await sentinel.openItem(1)
  await button('Exportar').click()
  await ui.getByText('Exportar Markdown', { exact: true }).click()
  await ui.getByText(/Exportado em/).waitFor()
  const file = readdirSync(sentinel.exports, { recursive: true }).map(String).find((name) => name.endsWith('.md'))!
  const text = readFileSync(join(sentinel.exports, file), 'utf8')
  expect(text).toContain('Chamadas de API do aplicativo')
  expect(text).toContain('"pedido": 7')
  expect(text).not.toMatch(/segredo-do-pedido|token-da-sessao/)
  await api('askBug', 1, 'resuma', { connector: 'claude', model: 'sonnet' })
  const asked = readFileSync(join(sentinel.dir, 'pedidos.txt'), 'utf8')
  expect(asked).toContain('/v1/pedidos')
  expect(asked).not.toMatch(/segredo-do-pedido|token-da-sessao/)
}, 30_000)

it('diz quando o aplicativo recusa o certificado e devolve a rede ao terminar', async () => {
  await button('Aplicativo').click()
  await panel().waitFor()
  await panel().getByLabel('Status').selectOption('')
  expect(await call('/v1/itens', '{}', system.cert)).not.toContain('200')
  await panel().getByRole('cell', { name: 'CONNECT' }).click()
  await panel('Chamada de API').getByText(/recusou o certificado do SentinelQA/).first().waitFor()
  await button('Voltar para a lista').click()
  await panel().getByRole('button', { name: 'Terminar' }).click()
  await panel().getByRole('button', { name: 'Começar de novo' }).waitFor()
  await until(() => expect(phone.trusted).toBe(false))
  expect(phone.proxy).toBe('proxy.antigo:3128')
  await expect(call('/v1/itens', '{}', phone.authority)).resolves.toBe('ECONNREFUSED')
  // O que foi lido continua à vista até a próxima vez.
  await panel().getByRole('cell', { name: /v1\/pedidos/ }).waitFor()
}, 30_000)

it('se o celular sai com a leitura ligada, a rede volta na próxima conexão', async () => {
  await start()
  expect(phone.proxy).toBe('127.0.0.1:41000')
  // No Electron, algumas conexões caíam ao abrir, e a chamada se perdia.
  const answers: string[] = []
  for (let turn = 0; turn < 20; turn++) answers.push(...(await Promise.all(Array.from({ length: 8 }, () => call('/v1/itens', '{}', phone.authority)))))
  expect(answers.filter((answer) => !answer.includes('200 OK'))).toEqual([])
  phone.unplug()
  await until(() => expect(JSON.parse(readFileSync(join(sentinel.dir, 'dados', 'android', 'rede.json'), 'utf8'))).toEqual({ 'emulator-5580': 'proxy.antigo:3128' }))
  await ui.getByText(/fica sem internet até ser ligado aqui de novo/).waitFor()
  phone.devices = 'emulator-5580          device product:sdk model:sdk_gphone64_x86_64 device:emu64x transport_id:3'
  await until(() => expect(phone.proxy).toBe('proxy.antigo:3128'))
  await until(async () => expect(await ui.getByText(/fica sem internet/).count()).toBe(0))
}, 30_000)

it('para um celular, salva os arquivos da versão de teste, sem a chave', async () => {
  await api('androidNetworkConfig')
  const folder = join(sentinel.exports, 'sentinelqa-rede-android')
  expect(readdirSync(folder, { recursive: true }).map(String).sort()).toEqual(['LEIA-ME.md', 'res', 'res/raw', 'res/raw/sentinelqa.pem', 'res/xml', 'res/xml/sentinelqa_rede.xml'])
  expect(readFileSync(join(folder, 'res/raw/sentinelqa.pem'), 'utf8')).toBe(phone.authority)
  const profile = join(sentinel.exports, 'perfil.zip')
  await sentinel.app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
  }, profile)
  expect(await api('exportProfile')).toBe(profile)
  // Em um zip, o conteúdo está comprimido: lê cada arquivo aberto.
  const files = unzipSync(readFileSync(profile))
  expect(Object.keys(files).length).toBeGreaterThan(0)
  for (const content of Object.values(files)) expect(Buffer.from(content).toString('latin1')).not.toMatch(KEY)
  // Nenhum arquivo escrito, incluindo o perfil exportado e os registros, tem a chave.
  expect(written()).not.toMatch(KEY)
  expect(sentinel.errors).toEqual([])
}, 30_000)

it('se o SentinelQA cai com a leitura ligada, a rede e o certificado voltam na próxima abertura', async () => {
  await start()
  expect(phone.proxy).toBe('127.0.0.1:41000')
  const child = sentinel.app.process()
  child.kill('SIGKILL')
  if (child.exitCode === null && child.signalCode === null) await once(child, 'exit')
  expect(phone.trusted).toBe(true)
  await sentinel.launch()
  ui = sentinel.ui
  await button('Aplicativo').click()
  await until(() => expect(phone.proxy).toBe('proxy.antigo:3128'))
  await until(() => expect(phone.trusted).toBe(false))
}, 40_000)
