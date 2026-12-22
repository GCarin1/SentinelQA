import { writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const LOGIN = `<!doctype html><title>Acesso</title><style>label { display: inline-block }</style>
<form onsubmit="event.preventDefault(); enviar()">
  <label id="rotulo-email">E-mail <input id="email" type="email"></label>
  <label>Senha <input id="senha" type="password"></label>
  <button type="button" id="mostrar" onclick="senha.type = 'text'">Mostrar senha</button>
  <select id="perfil" aria-label="Perfil"><option>Cliente</option><option>Gerente</option></select>
  <label id="rotulo-termos"><input id="termos" type="checkbox"> Aceito os termos</label>
  <label id="rotulo-aviso" style="position:relative"><input id="aviso" type="checkbox" style="display:none">Quero avisos</label>
  <button id="entrar">Entrar</button>
</form><div id="vazio" style="height:40px"><p style="width:10px"> </p></div>
<iframe id="quadro" srcdoc="<button>Interno</button>" style="width:200px;height:60px"></iframe>
<script>
  async function enviar() {
    await fetch('/entrar', { method: 'POST', body: JSON.stringify([email.value, senha.value, perfil.value, termos.checked, aviso.checked]) })
    localStorage.setItem('nome', 'Ana')
    location.href = 'http://localhost:' + location.port + '/painel?nome=Ana'
  }
</script>`
// A sessão depende do cookie, que a página não lê, e do armazenamento local.
const PANEL = (session: boolean) => `<!doctype html><title>Painel</title>
<div role="button" id="saudar" style="cursor:pointer" onclick="saida.textContent = ${session} && localStorage.getItem('nome') ? 'Conta de ' + localStorage.getItem('nome') : 'Sessão expirada'"><b id="dentro">Ver conta</b></div>
<p id="saida"></p><script>const nome = new URLSearchParams(location.search).get('nome'); if (nome) localStorage.setItem('nome', nome)</script>`

const received: unknown[] = []
const sentinel = new TestApp('return {}')
let server: Server
let port: number
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })

/** Roda uma função no processo principal com a página testada. */
const inSite = <T>(code: string): Promise<T> =>
  sentinel.app.evaluate(
    ({ webContents }, [script, end]) =>
      webContents.getAllWebContents().find((wc) => new URL(wc.getURL()).port === end)!.executeJavaScript(script!),
    [code, String(port)],
  )
const input = (...events: object[]) =>
  sentinel.app.evaluate(
    ({ webContents }, [list, end]) => {
      const wc = webContents.getAllWebContents().find((item) => new URL(item.getURL()).port === end)!
      wc.focus()
      for (const event of list) wc.sendInputEvent(event as never)
    },
    [events, String(port)] as const,
  )
/** Clique de verdade, no centro do elemento ou perto do começo dele. */
async function click(selector: string, corner = false) {
  const at = await inSite<{ x: number; y: number }>(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
    return ${corner} ? { x: Math.round(r.right - 6), y: Math.round(r.y + r.height / 2) } : { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
  const press = { button: 'left', clickCount: 1, ...at }
  await input({ type: 'mouseMove', ...at }, { type: 'mouseDown', ...press }, { type: 'mouseUp', ...press })
}
const type = (text: string) => input(...[...text].map((keyCode) => ({ type: 'char', keyCode })))
const press = (keyCode: string) =>
  input({ type: 'keyDown', keyCode }, ...(keyCode === 'Enter' ? [{ type: 'char', keyCode: '\r' }] : []), { type: 'keyUp', keyCode })
const lines = () => ui.locator('.record .steps li').allInnerTexts()
const expectLines = (last: string) => vi.waitFor(async () => expect((await lines()).at(-1)).toBe(last), 4000)

beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url === '/entrar') {
      let body = ''
      request.on('data', (chunk) => (body += chunk))
      request.on('end', () => (received.push(JSON.parse(body)), response.end()))
      return
    }
    const { pathname } = new URL(request.url!, 'http://x')
    if (pathname === '/sessao') response.setHeader('Set-Cookie', 'sessao=1; HttpOnly; Path=/')
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    response.end(pathname === '/login' ? LOGIN : PANEL(/sessao=1/.test(request.headers.cookie ?? '')))
  })
  await new Promise<void>((resolve) => server.listen(0, resolve))
  port = (server.address() as AddressInfo).port
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('grava em Gherkin o que a pessoa faz no site', async () => {
  await ui.getByLabel('Endereço').fill(`http://127.0.0.1:${port}/login`)
  await ui.getByLabel('Endereço').press('Enter')
  await vi.waitFor(async () => expect(await inSite('document.title')).toBe('Acesso'))
  await button('Gravar teste').click()
  await expectLines(`Dado que abro "http://127.0.0.1:${port}/login"`)
  expect(await button('Relatar elemento').isDisabled()).toBe(true)

  await click('#rotulo-email')
  await type('ana@empresa.com')
  await expectLines('Quando preencho "E-mail" com "ana@empresa.com"')
  await click('#senha')
  await type('s3nh4')
  await click('#mostrar')
  await click('#senha')
  await type('!')
  await expectLines('E preencho "Senha" com a senha de teste')
  await inSite('perfil.focus()')
  await press('Down')
  await expectLines('E seleciono "Gerente" em "Perfil"')
  await click('#rotulo-termos', true)
  await expectLines('E clico em "Aceito os termos"')
  await click('#rotulo-aviso')
  await expectLines('E clico em "Quero avisos"')
  await click('#vazio')
  await click('#quadro')
  await ui.getByText('dentro de um quadro (iframe)').waitFor()
  await sentinel.shot('gravacao')
  await click('#senha')
  await press('Enter')
  await vi.waitFor(async () => expect(await inSite('document.title')).toBe('Painel'), 5000)
  // Outra origem: a gravação continua no novo processo da página.
  await click('#dentro')
  await expectLines('E clico em "Ver conta"')
  await button('Desfazer').click()
  await expectLines('E pressiono a tecla "Enter"')
  await click('#dentro')
  await button('Verificar elemento').click()
  await button('Clique no resultado').waitFor()
  await click('#saida')
  await expectLines('Então vejo o texto "Sessão expirada"')

  expect(await lines()).toEqual([
    `Dado que abro "http://127.0.0.1:${port}/login"`,
    'Quando preencho "E-mail" com "ana@empresa.com"',
    'E preencho "Senha" com a senha de teste',
    'E clico em "Mostrar senha"',
    'E preencho "Senha" com a senha de teste',
    'E seleciono "Gerente" em "Perfil"',
    'E clico em "Aceito os termos"',
    'E clico em "Quero avisos"',
    'E clico em "Senha"',
    'E pressiono a tecla "Enter"',
    'E clico em "Ver conta"',
    'Então vejo o texto "Sessão expirada"',
  ])
  expect(received).toEqual([['ana@empresa.com', 's3nh4!', 'Gerente', true, true]])
})

it('a página testada não enxerga a gravação', async () => {
  expect(await inSite('typeof sentinelRecord + typeof window.__sentinelRecorder')).toBe('undefinedundefined')
})

it('salva e reexecuta o teste gravado, sem IA', async () => {
  await ui.getByLabel('Funcionalidade').fill('Acesso')
  await ui.getByLabel('Cenário').fill('Gerente entra')
  await sentinel.shot('gravacao-pronta')
  await button('Salvar teste').click()
  await ui.getByRole('heading', { name: 'Gerente entra' }).waitFor()
  await button('Executar').click()
  await ui.locator('.bug-list .badge.ok').waitFor()
  expect(received).toHaveLength(2)
  expect(received[1]).toEqual(received[0])
  await sentinel.uiShot('teste-gravado')
})

it('no Chrome, o teste só entra com a sessão quando o usuário pede', async () => {
  await button('Navegador').click()
  await ui.getByLabel('Endereço').fill(`http://localhost:${port}/sessao`)
  await ui.getByLabel('Endereço').press('Enter')
  await vi.waitFor(async () => expect(await inSite('location.pathname')).toBe('/sessao'))
  await inSite('localStorage.setItem("nome", "Ana")')
  await button('Gravar teste').click()
  await expectLines(`Dado que abro "http://localhost:${port}/sessao"`)
  await ui.getByLabel('Endereço').fill(`http://localhost:${port}/painel`)
  await ui.getByLabel('Endereço').press('Enter')
  await expectLines(`Dado que abro "http://localhost:${port}/painel"`)
  await vi.waitFor(async () => expect(await inSite('location.pathname + document.readyState')).toBe('/painelcomplete'))
  await click('#dentro')
  await expectLines('Quando clico em "Ver conta"')
  await button('Verificar elemento').click()
  await button('Clique no resultado').waitFor()
  await click('#saida')
  await expectLines('Então vejo o texto "Conta de Ana"')
  await ui.getByLabel('Funcionalidade').fill('Conta')
  await ui.getByLabel('Cenário').fill('Ver a conta')
  await button('Salvar teste').click()
  await ui.getByRole('heading', { name: 'Ver a conta' }).waitFor()
  await sentinel.runOptions()
  await ui.getByRole('combobox', { name: 'Navegador' }).selectOption({ label: 'Chrome' })
  await ui.getByLabel('Mostrar a janela').click()
  await ui.keyboard.press('Escape')
  await button('Executar').click()
  await ui.locator('.steps').getByText('O texto "Conta de Ana" não apareceu').waitFor({ timeout: 15_000 })
  await sentinel.runOptions()
  await ui.getByLabel('Usar o login do navegador embutido').click()
  // Em janelas menores, as opções abertas ficam sobre o detalhe.
  await ui.keyboard.press('Escape')
  await button('Executar').click()
  await ui.locator('.bug-list [aria-current] .badge.ok').waitFor({ timeout: 15_000 })
  await sentinel.uiShot('login-reaproveitado')
})

it('descartar libera o navegador, e um contrato de API entra resumido', async () => {
  await button('Navegador').click()
  await button('Gravar teste').click()
  await click('#dentro')
  await vi.waitFor(async () => expect(await ui.locator('.record .steps li').count()).toBeGreaterThan(1))
  // Com passos gravados, descartar pergunta antes, no próprio painel.
  await button('Descartar').click()
  await button('Continuar gravando').click()
  expect(await ui.locator('.record').count()).toBe(1)
  await button('Descartar').click()
  await button('Descartar gravação').click()
  await vi.waitFor(async () => expect(await button('Relatar elemento').isEnabled()).toBe(true))
  await click('#dentro')
  expect(await ui.locator('.record').count()).toBe(0)

  const file = join(sentinel.dir, 'contrato.yaml')
  writeFileSync(file, 'openapi: 3.1.0\ninfo: { title: Contas }\npaths:\n  /contas:\n    get: { summary: Lista as contas, responses: { 200: { description: OK } } }\n')
  await sentinel.app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
  }, file)
  await button('Conhecimento').click()
  await button('Importar arquivos').click()
  await ui.getByRole('button', { name: /^API Contas/ }).click()
  expect(await ui.getByLabel('Conteúdo').inputValue()).toContain('GET /contas: Lista as contas\nResposta 200 (OK)')
  expect(sentinel.errors).toEqual([])
})
