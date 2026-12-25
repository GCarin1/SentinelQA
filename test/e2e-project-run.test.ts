import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { ProjectFolder, secretKey } from '../src/main/project-files'
import type { ProjectContent, ProjectTest } from '../src/shared/project'
import type { ScreenElement } from '../src/shared/screens'
import type { Step } from '../src/shared/steps'

/** Cada ambiente é um servidor, e conta o que recebeu. */
interface System {
  origin: string
  server: Server
  logins: string[]
  /** Para cada visita ao painel, se havia sessão. */
  panel: boolean[]
  coupons: string[]
  orders: number
}

const password = `zq${randomUUID().slice(0, 8)}`
const token = `tk${randomUUID().slice(0, 8)}`

const LOGIN = `<!doctype html><title>Acesso</title><form>
<label>Usuário <input id="usuario"></label><label>Senha <input id="senha" type="password"></label><button>Entrar</button></form><p id="erro"></p><script>
document.querySelector('form').onsubmit = async (event) => {
  event.preventDefault()
  const resposta = await fetch('/api/entrar', { method: 'POST', body: JSON.stringify({ usuario: usuario.value, senha: senha.value }) })
  if (resposta.ok) location.href = '/painel'
  else erro.textContent = 'Senha errada'
}
</script>`
const SHOP = (title: string) => `<!doctype html><title>Loja</title><h1>${title}</h1>
<div data-testid="aviso">Frete grátis</div>
<p>Promoções do dia</p>
<label>Cupom <input id="cupom"></label><button type="button" id="aplicar">Aplicar</button>
<button type="button" id="finalizar" disabled>Finalizar</button>
<label>Quantidade <input id="quantidade" value="1"></label>
<div id="linha" ondblclick="this.textContent='Editando'" onmouseenter="this.title='x'">Linha 1</div>
<div id="cartao" draggable="true" ondragstart="event.dataTransfer.setData('text', 'Cartão')">Cartão</div>
<div id="feito" ondragover="event.preventDefault()" ondrop="event.preventDefault(); this.textContent = event.dataTransfer.getData('text') + ' entregue'">Feito</div>
<button type="button" onclick="arquivo.click()">Anexar</button><input id="arquivo" type="file" hidden onchange="this.previousElementSibling.title=recebido.textContent=this.files[0].name + ' ' + this.files[0].size"><p id="recebido"></p>
<p id="total">Total: 100,00</p><p id="pedidos"></p><script>
const totais = { PROMO10: '90,00', FRETE5: '95,00' }
aplicar.onclick = async () => {
  await fetch('/api/cupom', { method: 'POST', body: cupom.value })
  total.textContent = 'Total: ' + (totais[cupom.value] || '100,00')
  finalizar.disabled = false
}
quantidade.oninput = () => quantidade.setAttribute('aria-invalid', String(!/^[0-9]+$/.test(quantidade.value)))
fetch('/api/pedidos').then((resposta) => { if (!resposta.ok) throw 0; return resposta.json() })
  .then((lista) => (pedidos.textContent = lista.join(', ')), () => (pedidos.textContent = 'Falha ao carregar'))
</script>`

async function start(name: string): Promise<System> {
  const system = { origin: '', logins: [], panel: [], coupons: [], orders: 0 } as unknown as System
  system.server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      const { pathname } = new URL(request.url!, 'http://x')
      const inside = /sessao=aberta/.test(request.headers.cookie ?? '')
      const html = (text: string) => response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(text)
      const json = (status: number, value: unknown, headers: Record<string, string> = {}) =>
        response.writeHead(status, { 'Content-Type': 'application/json', ...headers }).end(JSON.stringify(value))
      if (pathname === '/api/entrar') {
        system.logins.push(body)
        const sent = JSON.parse(body) as { usuario: string; senha: string }
        return sent.usuario === 'ana' && sent.senha === password ? json(200, {}, { 'Set-Cookie': 'sessao=aberta; Path=/' }) : json(401, {})
      }
      if (pathname === '/api/cupom') {
        system.coupons.push(body)
        return json(200, {})
      }
      if (pathname === '/api/pedidos') {
        system.orders++
        return json(200, ['Pedido 7'])
      }
      if (pathname === '/api/saude') return json(200, { status: 'ativo', ambiente: name, itens: [{ nome: 'caneta', quantidade: 3 }] })
      if (pathname === '/api/itens')
        return json(request.headers.authorization === `Bearer ${token}` && request.method === 'POST' ? 201 : 401, { recebido: body })
      if (pathname === '/painel') {
        system.panel.push(inside)
        return html(`<!doctype html><title>Painel</title><p>${inside ? 'Olá, ana' : 'Sem sessão'}</p>`)
      }
      if (pathname === '/loja') return html(SHOP(name))
      return html(LOGIN)
    })
  })
  await new Promise<void>((done) => system.server.listen(0, '127.0.0.1', done))
  system.origin = `http://127.0.0.1:${(system.server.address() as AddressInfo).port}`
  return system
}

const element = (id: string, name: string, kind: string, ...selectors: string[]): ScreenElement => ({
  id,
  name,
  kind,
  selectors,
  status: null,
  checkedAt: null,
})
const USER = element('el-usuario', 'Usuário', 'textbox', 'rotulo=Usuário')
const PASS = element('el-senha', 'Senha', 'textbox', 'rotulo=Senha')
const ENTER = element('el-entrar', 'Entrar', 'button', 'papel=button|Entrar')
const COUPON = element('el-cupom', 'Cupom', 'textbox', 'rotulo=Cupom')
const APPLY = element('el-aplicar', 'Aplicar', 'button', 'papel=button|Aplicar')
const FINISH = element('el-finalizar', 'Finalizar', 'button', 'papel=button|Finalizar')
const AMOUNT = element('el-quantidade', 'Quantidade', 'textbox', '#quantidade')
const TOTAL = element('el-total', 'Total', '', '#total')
const NOTICE = element('el-aviso', 'Aviso de frete', '', '[data-testid="aviso"]')
const PROMO = element('el-promo', 'Promoções do dia', '', 'texto=|Promoções do dia')
const LINE = element('el-linha', 'Linha', '', '#linha')
const CARD = element('el-cartao', 'Cartão', '', '#cartao')
const DONE = element('el-feito', 'Feito', '', '#feito')
const SEND = element('el-anexar', 'Anexar', 'button', 'papel=button|Anexar')
const on = ({ id, name, selectors }: ScreenElement) => ({ label: name, selectors, element: id })

let one: System
let two: System
let dir: string
let secrets: Map<string, string>
let content: ProjectContent

function build(site: string): ProjectContent {
  let minute = 10
  const test = (feature: string, name: string, steps: Step[], more: Partial<ProjectTest> = {}): ProjectTest => ({
    uid: randomUUID(),
    feature,
    name,
    steps,
    examples: null,
    tags: [],
    covers: [],
    viewport: null,
    folder: '',
    createdAt: `2026-12-23T10:${minute++}:00.000Z`,
    ...more,
  })
  const shop: Step = { action: 'abrir', url: `${site}/loja` }
  const apply = (value: string): Step => ({ action: 'usar', method: 'Aplicar cupom', values: { cupom: value } })
  return {
    id: randomUUID(),
    name: 'Loja de exemplo',
    tests: [
      test('Acesso', 'Aproveita a sessão do login', [
        { action: 'abrir', url: `${site}/painel` },
        { action: 'ver-texto', value: 'Olá, ana' },
        { action: 'ver-url', value: '/painel' },
      ]),
      test('Acesso', 'Continua com a sessão', [
        { action: 'abrir', url: `${site}/painel` },
        { action: 'recarregar' },
        { action: 'ver-texto', value: 'Olá, ana' },
        { action: 'nao-ver-texto', value: 'Sem sessão' },
      ]),
      test(
        'Acesso',
        'Visitante começa sem sessão',
        [
          { action: 'abrir', url: `${site}/painel` },
          { action: 'ver-texto', value: 'Sem sessão' },
        ],
        { session: 'limpa' },
      ),
      test(
        'Compras',
        'A tela responde ao que se faz',
        [
          shop,
          { action: 'ver-estado', target: on(FINISH), state: 'desabilitado' },
          { action: 'ver-elemento', target: on(NOTICE) },
          { action: 'ver-elemento', target: on(PROMO) },
          { action: 'preencher', target: on(COUPON), value: 'PROMO10' },
          { action: 'clicar', target: on(APPLY) },
          { action: 'ver-valor', target: on(TOTAL), value: '90,00' },
          { action: 'ver-estado', target: on(FINISH), state: 'habilitado' },
          { action: 'preencher', target: on(AMOUNT), value: 'muitas' },
          { action: 'ver-estado', target: on(AMOUNT), state: 'recusado' },
          { action: 'ver-valor', target: on(AMOUNT), value: 'muitas' },
          { action: 'ver-url', value: '/loja' },
          { action: 'passar-mouse', target: on(LINE) },
          { action: 'duplo-clique', target: on(LINE) },
          { action: 'ver-texto', value: 'Editando' },
          { action: 'arrastar', target: on(CARD) },
          { action: 'soltar', target: on(DONE) },
          { action: 'ver-texto', value: 'Cartão entregue' },
          { action: 'ver-tempo', metric: 'conteudo', limit: 30 },
          { action: 'enviar-arquivo', target: on(SEND), name: 'nota.pdf', size: 20 },
          { action: 'ver-texto', value: 'nota.pdf 20480' },
        ],
        { tags: ['fumaça'] },
      ),
      test('Compras', 'O "fluxo" serve com d\'outro valor', [
        shop,
        apply('PROMO10'),
        { action: 'ver-texto', value: '90,00' },
        apply('FRETE5'),
        { action: 'ver-texto', value: '95,00' },
      ]),
      test('Compras', 'Cada cupom da tabela', [shop, apply('<codigo>'), { action: 'ver-valor', target: on(TOTAL), value: '<total>' }], {
        examples: {
          columns: ['codigo', 'total'],
          rows: [
            ['PROMO10', '90,00'],
            ['FRETE5', '95,00'],
            ['NADA', '100,00'],
          ],
        },
      }),
      test('Serviços', 'A API responde com os campos', [
        shop,
        {
          action: 'requisicao',
          method: 'GET',
          url: `${site}/api/saude`,
          status: 200,
          contains: 'ativo',
          fields: [
            { path: 'itens[0].nome', value: 'caneta' },
            { path: 'itens[0].quantidade', value: '3' },
            { path: 'ambiente', value: '<TITULO>' },
          ],
          save: [{ name: 'produto', path: 'itens[0].nome' }],
        },
        {
          action: 'requisicao',
          method: 'POST',
          url: `${site}/api/itens`,
          headers: { Authorization: `Bearer ${token}` },
          body: '{"nome":"<produto>"}',
          status: 201,
          contains: 'caneta',
        },
      ]),
      test('Serviços', 'A falha simulada aparece e depois some', [
        { action: 'simular', method: 'GET', url: '/api/pedidos', effect: 'resposta', status: 500 },
        shop,
        { action: 'ver-texto', value: 'Falha ao carregar' },
        { action: 'parar-simulacao' },
        { action: 'recarregar' },
        { action: 'ver-texto', value: 'Pedido 7' },
      ]),
      test('Ambiente', 'Mostra o ambiente escolhido', [shop, { action: 'ver-texto', value: '<TITULO>' }]),
    ],
    screens: [
      { id: 'tela-acesso', name: 'Acesso', url: '/entrar', elements: [USER, PASS, ENTER] },
      { id: 'tela-loja', name: 'Loja', url: '/loja', elements: [COUPON, APPLY, FINISH, AMOUNT, TOTAL, NOTICE, PROMO, LINE, CARD, DONE, SEND] },
    ],
    methods: [
      {
        uid: randomUUID(),
        name: 'Entrar no sistema',
        params: ['usuario', 'senha'],
        steps: [
          { action: 'abrir', url: `${site}/entrar` },
          { action: 'preencher', target: on(USER), value: '<usuario>' },
          { action: 'preencher', target: on(PASS), value: '<senha>', secret: true },
          { action: 'clicar', target: on(ENTER) },
        ],
      },
      {
        uid: randomUUID(),
        name: 'Aplicar cupom',
        params: ['cupom'],
        steps: [
          { action: 'preencher', target: on(COUPON), value: '<cupom>' },
          { action: 'clicar', target: on(APPLY) },
        ],
      },
    ],
    suites: [{ id: randomUUID(), name: 'Fumaça', goal: 'fumaca', tags: ['fumaça'] }],
    environments: [
      { name: 'Um', site, api: '', data: [{ name: 'TITULO', value: 'Ambiente Um', secret: false }] },
      { name: 'Segundo ambiente', site: two.origin, api: '', data: [{ name: 'TITULO', value: 'Ambiente Dois', secret: false }] },
    ],
    data: [],
    login: { method: 'Entrar no sistema', values: { usuario: 'ana', senha: password } },
  }
}

interface Ran {
  code: number
  out: string
}
/** Processo filho sem bloquear este, que atende os servidores. */
const node = (args: string[], env: Record<string, string> = {}): Promise<Ran> =>
  new Promise((done) => {
    const clean = Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !/^(QA_|CI$|NODE_OPTIONS$|VITEST|FORCE_COLOR)/.test(name)),
    ) as Record<string, string>
    execFile(
      process.execPath,
      args,
      { cwd: dir, env: { ...clean, ...env }, timeout: 150_000, maxBuffer: 20 * 1024 * 1024 },
      (error, stdout, stderr) => done({ code: error ? Number(error.code ?? 1) : 0, out: `${stdout}\n${stderr}` }),
    )
  })

/** Os valores secretos, como o `.env` de quem vai executar. */
const credentials = () => {
  const names = [...readFileSync(join(dir, '.env.example'), 'utf8').matchAll(/^QA_(?!AMBIENTE)(\w+)=/gm)].map((found) => found[1]!)
  return Object.fromEntries(names.map((name) => [`QA_${name}`, secrets.get(secretKey('', name)) ?? '']))
}
/** Navegador já instalado na máquina, quando a versão baixada não é a do Playwright do repositório. */
const CHROME = process.env['SENTINELQA_CHROME'] ?? '/opt/pw-browsers/chromium'
const playwright = (env: Record<string, string> = {}) => {
  const args = [join(dir, 'node_modules/@playwright/test/cli.js'), 'test', '--reporter=list', '--workers=2', '--retries=0']
  if (existsSync(CHROME)) {
    // O arquivo gerado fica como está: este só diz onde o navegador se encontra.
    writeFileSync(
      join(dir, 'aqui.config.ts'),
      `import base from './playwright.config'\nexport default { ...base, use: { ...base.use, launchOptions: { executablePath: ${JSON.stringify(CHROME)} } } }\n`,
    )
    args.push('--config=aqui.config.ts')
  }
  return node(args, { ...credentials(), ...env })
}
/** 9 testes, um deles com 3 linhas de exemplo, mais o setup. */
const TOTAL_RUNS = 12
const reset = () => {
  for (const system of [one, two]) Object.assign(system, { logins: [], panel: [], coupons: [], orders: 0 })
}

beforeAll(async () => {
  one = await start('Ambiente Um')
  two = await start('Ambiente Dois')
  dir = mkdtempSync(join(tmpdir(), 'sentinel-projeto-'))
  secrets = new Map()
  content = build(one.origin)
  ProjectFolder.create(dir, content, {
    secrets: { get: (key) => secrets.get(key) ?? '', set: (key, value) => void secrets.set(key, value) },
    copies: mkdtempSync(join(tmpdir(), 'sentinel-copias-')),
  })
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'), 'dir')
}, 60_000)
afterAll(() => {
  for (const system of [one, two]) {
    system?.server.closeAllConnections()
    system?.server.close()
  }
  if (dir) rmSync(dir, { recursive: true, force: true })
})

it('os roteiros não chamam a base comum', () => {
  const specs = readdirSync(join(dir, 'tests'), { recursive: true, encoding: 'utf8' }).filter((path) => path.endsWith('.ts'))
  expect(specs).toHaveLength(content.tests.length + 1)
  expect(specs.filter((path) => /from '[./]*core\//.test(readFileSync(join(dir, 'tests', path), 'utf8')))).toEqual([])
})

it('o projeto gerado compila', async () => {
  const { code, out } = await node([join(dir, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', dir])
  expect(out.trim()).toBe('')
  expect(code).toBe(0)
}, 120_000)

it('os testes passam no Playwright Test, com um único login no setup', async () => {
  reset()
  const { code, out } = await playwright()
  expect(code, out).toBe(0)
  expect(out).toMatch(new RegExp(`\\b${TOTAL_RUNS} passed\\b`))
  expect(out).not.toMatch(/\d+ (skipped|flaky|did not run)/)

  expect(one.logins).toHaveLength(1)
  // O setup chega ao painel, um teste o visita, outro o visita e recarrega, e só o visitante chega sem sessão.
  expect([...one.panel].sort()).toEqual([false, true, true, true, true])
  expect(one.coupons.sort()).toEqual(['FRETE5', 'FRETE5', 'NADA', 'PROMO10', 'PROMO10', 'PROMO10'])
  expect(two.logins).toEqual([])
  expect(two.coupons).toEqual([])

  expect(existsSync(join(dir, '.auth', 'sessao.json'))).toBe(true)
  expect(readFileSync(join(dir, '.auth', 'sessao.json'), 'utf8')).toContain('sessao')
  expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toMatch(/^\/?\.auth\/?$/m)
}, 180_000)

it('QA_AMBIENTE leva os mesmos testes ao segundo ambiente', async () => {
  reset()
  const { code, out } = await playwright({ QA_AMBIENTE: 'Segundo ambiente' })
  expect(code, out).toBe(0)
  expect(out).toMatch(new RegExp(`\\b${TOTAL_RUNS} passed\\b`))
  expect(two.logins).toHaveLength(1)
  expect(two.coupons).toHaveLength(6)
  expect(one.logins).toEqual([])
  expect(one.panel).toEqual([])
  expect(one.coupons).toEqual([])
  expect(one.orders).toBe(0)
}, 180_000)
