import { randomInt, randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { afterAll, describe, expect, it } from 'vitest'
import { exportProfile, importProfile } from '../src/main/profile'
import { ProjectFolder } from '../src/main/project-files'
import { analyze } from '../src/main/security'
import { findLibraries } from '../src/main/security/libraries'
import { within } from '../src/main/security/limit'
import { Store } from '../src/main/store'
import { checkSteps } from '../src/shared/editing'
import { countProblems, judge, localDay, problemBugText, problemsMessage, type Accepted } from '../src/shared/problems'
import type { ProjectContent, ProjectTest } from '../src/shared/project'
import { securityOptions, toProblems } from '../src/shared/security'
import { findSecurity, hasSecretPath, isLocal, type PageCookie, type PageFacts, type PageResponse, type SecurityFinding } from '../src/shared/security-rules'
import { toPlaywright, type LeafStep, type Step } from '../src/shared/steps'
import type { NetworkDetail } from '../src/shared/types'

const temps: string[] = []
const temp = () => {
  const dir = mkdtempSync(join(tmpdir(), 'sentinel-seg-'))
  temps.push(dir)
  return dir
}
afterAll(() => temps.forEach((dir) => rmSync(dir, { recursive: true, force: true })))

// ---- Dados montados em memória: nenhum pedido sai daqui

const SITE = 'https://loja.example.com'
const PAGE = `${SITE}/conta`
const GOOD = {
  'content-type': 'text/html; charset=utf-8',
  'strict-transport-security': 'max-age=31536000',
  'content-security-policy': "default-src 'self'; frame-ancestors 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
}
interface Case {
  url?: string
  /** Cabeçalhos trocados na resposta da página. Vazio tira o cabeçalho. */
  headers?: Record<string, string>
  more?: Partial<PageResponse>[]
  facts?: Partial<PageFacts>
}
const response = (more: Partial<PageResponse>): PageResponse => ({ url: PAGE, method: 'GET', type: 'document', status: 200, headers: { ...GOOD }, body: null, ...more })
function facts({ url = PAGE, headers = {}, more = [], facts = {} }: Case): PageFacts {
  const sent = Object.fromEntries(Object.entries({ ...GOOD, ...headers }).filter(([, value]) => value))
  return { url, metaCsp: [], forms: [], insecure: [], storage: [], cookies: [], responses: [response({ url, headers: sent }), ...more.map(response)], ...facts }
}
const find = (input: Case) => findSecurity(facts(input), input.url ?? PAGE)
const rules = (input: Case) => find(input).map(({ rule }) => rule)

const token = () => randomUUID().slice(0, 8)
const jwt = () => `eyJ${randomUUID().slice(0, 8)}.${randomUUID().slice(0, 8)}.${randomUUID().slice(0, 8)}`
const email = () => `pessoa.${token()}@exemplo.com`
function cpf(): string {
  const digits = Array.from({ length: 9 }, () => randomInt(10))
  for (const size of [9, 10]) digits.push(((digits.slice(0, size).reduce((sum, digit, index) => sum + digit * (size + 1 - index), 0) * 10) % 11) % 10)
  return digits.join('')
}
const formatted = (value: string) => value.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
function card(): string {
  const digits = [4, ...Array.from({ length: 14 }, () => randomInt(10))]
  const sum = digits.toReversed().reduce((total, digit, index) => total + (index % 2 ? digit : digit * 2 > 9 ? digit * 2 - 9 : digit * 2), 0)
  return [...digits, (10 - (sum % 10)) % 10].join('')
}

const cookie = (more: Partial<PageCookie> = {}): PageCookie => ({ name: 'sessao', secure: true, httpOnly: true, sameSite: 'Lax', ...more })
const form = (action: string, secret = false) => ({ action, method: 'post', secret, name: 'entrar' })
const api = (body: string | null, more: Partial<PageResponse> = {}) => ({ url: `${SITE}/api/x`, type: 'xhr', status: 500, headers: { 'content-type': 'application/json' }, body, ...more })

describe('cada regra aponta o defeito e não aponta a resposta correta', () => {
  const HTTP = 'http://loja.example.com/conta'
  const table: [string, Case, Case][] = [
    ['sem-https', { url: HTTP }, {}],
    ['formulario-sem-https', { facts: { forms: [form('http://loja.example.com/entrar')] } }, { facts: { forms: [form(`${SITE}/entrar`)] } }],
    ['senha-sem-https', { facts: { forms: [form('http://outro.example.org/entrar', true)] } }, { facts: { forms: [form('http://127.0.0.1:3000/entrar', true)] } }],
    ['conteudo-misto-ativo', { facts: { insecure: [{ url: 'http://cdn.example.org/a.js', active: true }] } }, {}],
    ['conteudo-misto', { facts: { insecure: [{ url: 'http://cdn.example.org/a.png', active: false }] } }, { url: HTTP, facts: { insecure: [{ url: 'http://cdn.example.org/a.png', active: false }] } }],
    ['hsts', { headers: { 'strict-transport-security': '' } }, { headers: { 'strict-transport-security': 'max-age=15552000' } }],
    ['hsts', { headers: { 'strict-transport-security': 'max-age=60' } }, {}],
    ['csp-ausente', { headers: { 'content-security-policy': '' } }, { headers: { 'content-security-policy': '' }, facts: { metaCsp: ["script-src 'self'"] } }],
    ['csp-fraca', { headers: { 'content-security-policy': "script-src 'self' 'unsafe-inline'; frame-ancestors 'self'" } }, { headers: { 'content-security-policy': "script-src 'nonce-abc' 'unsafe-inline'; frame-ancestors 'self'" } }],
    ['csp-fraca', { headers: { 'content-security-policy': "default-src *; frame-ancestors 'self'" } }, { headers: { 'content-security-policy': "default-src *, script-src 'self'; frame-ancestors 'self'" } }],
    ['quadro', { headers: { 'content-security-policy': "default-src 'self'" } }, { headers: { 'content-security-policy': "default-src 'self'", 'x-frame-options': 'DENY' } }],
    ['referencia', { headers: { 'referrer-policy': 'unsafe-url' } }, { headers: { 'referrer-policy': 'unsafe-url, no-referrer' } }],
    ['nosniff', { headers: { 'x-content-type-options': '' } }, {}],
    ['nosniff', { more: [{ url: `${SITE}/a.js`, type: 'script', headers: {} }] }, { more: [{ url: 'https://cdn.example.org/a.js', type: 'script', headers: {} }] }],
    ['cors', { more: [api(null, { status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-credentials': 'true' } })] }, { more: [api(null, { status: 200, headers: { 'access-control-allow-origin': '*' } })] }],
    ['versao-servidor', { headers: { server: 'nginx/1.18.0' } }, { headers: { server: 'nginx' } }],
    ['versao-servidor', { headers: { 'x-powered-by': 'PHP/8.1' } }, {}],
    ...(
      [
        ['{"erro":"at com.loja.Pedido.salvar(Pedido.java:42)"}', 'Java'],
        ['Traceback (most recent call last):\n  File "a.py", line 1', 'Python'],
        ['   at Loja.Pedidos.Salvar(Int32 id) in C:\\app\\Pedidos.cs:line 30', '.NET'],
        ['<b>Fatal error</b>: Uncaught Error in <b>/var/www/a.php</b> on line <b>7</b>', 'PHP'],
        ['TypeError: x\n    at salvar (/app/src/pedidos.js:10:5)', 'Node'],
        ['SQLSTATE[42000]: Syntax error', 'banco'],
      ] as const
    ).map(([body]): [string, Case, Case] => ['erro-interno', { more: [api(body)] }, { more: [api('{"erro":"Não foi possível salvar. Tente de novo."}')] }]),
    ['segredo-no-endereco', { url: `${PAGE}?access_token=abc123` }, { url: `${PAGE}?csrf_token=abc123&token_type=bearer` }],
    ['segredo-no-endereco', { more: [api(null, { url: `${SITE}/api?password=abc`, status: 200 })] }, { url: `${PAGE}?pagina=2` }],
    ['dado-no-endereco-cpf', { url: `${PAGE}?doc=${cpf()}` }, { url: `${PAGE}?pedido=11111111111` }],
    ['dado-no-endereco-numero-de-cartao', { url: `${PAGE}?n=4111111111111111` }, { url: `${PAGE}?n=4111111111111112` }],
    ['dado-no-endereco-e-mail', { url: `${PAGE}?quem=ana@exemplo.com` }, { url: `${PAGE}?quem=ana` }],
    ['cors-nulo', { more: [api(null, { status: 200, headers: { 'access-control-allow-origin': 'null', 'access-control-allow-credentials': 'true' } })] }, {}],
    ['csp-fraca', { headers: { 'content-security-policy': "script-src https://*; frame-ancestors 'self'" } }, { headers: { 'content-security-policy': "script-src https://*.example.com; frame-ancestors 'self'" } }],
    ['csp-fraca', { headers: { 'content-security-policy': "script-src *:*; frame-ancestors 'self'" } }, {}],
    ['quadro', { headers: { 'content-security-policy': "default-src 'self'; frame-ancestors *" } }, { headers: { 'content-security-policy': "default-src 'self'; frame-ancestors https://a.example.com" } }],
    ['nosniff', { headers: { 'x-content-type-options': 'outro' } }, { headers: { 'x-content-type-options': 'nosniff, nosniff' } }],
    ['nosniff', { headers: { 'x-content-type-options': '' } }, { headers: { 'x-content-type-options': 'nosniff\nnosniff' } }],
    ['referencia', { headers: { 'referrer-policy': 'no-referrer\nunsafe-url' } }, { headers: { 'referrer-policy': 'unsafe-url' }, facts: { metaReferrer: 'no-referrer' } }],
    ['conteudo-misto-ativo', { facts: { insecure: [{ url: 'http://cdn.example.org/a.js', active: true }] } }, { facts: { metaCsp: ['upgrade-insecure-requests'], insecure: [{ url: 'http://cdn.example.org/a.js', active: true }] } }],
    ...['reset_token', 'resetToken', 'api_key', 'apiKey', 'accesstoken', 'account_token'].map((name): [string, Case, Case] => ['segredo-no-endereco', { url: `${PAGE}?${name}=abc123` }, { url: `${PAGE}?next_page_token=abc123&token_count=2` }]),
    ...['.AspNetCore.Cookies', '.AspNetCore.Identity.Application', 'wordpress_logged_in_a1'].map((name): [string, Case, Case] => ['cookie-httponly', { facts: { cookies: [cookie({ name, httpOnly: false })] } }, { facts: { cookies: [cookie({ name: '.AspNetCore.Antiforgery.x', httpOnly: false })] } }]),
    ['dado-no-endereco-numero-de-cartao', { url: `${PAGE}?n=4111111111111111` }, { more: [api(null, { url: 'https://medir.example.org/c?id=4000000000000002', status: 200 })] }],
    ['cookie-secure', { facts: { cookies: [cookie({ secure: false })] } }, { facts: { cookies: [cookie()] } }],
    ['cookie-httponly', { facts: { cookies: [cookie({ httpOnly: false })] } }, { facts: { cookies: [cookie({ name: 'csrf_token', httpOnly: false }), cookie({ name: 'tema', httpOnly: false })] } }],
    ['cookie-samesite', { facts: { cookies: [cookie({ sameSite: 'None' })] } }, { facts: { cookies: [cookie({ sameSite: 'Strict' })] } }],
    ['token-no-armazenamento', { facts: { storage: [{ where: 'localStorage', key: 'access_token', value: 'a'.repeat(32) }] } }, { facts: { storage: [{ where: 'localStorage', key: 'tema', value: 'escuro' }, { where: 'localStorage', key: 'token_expires_at', value: '2026-12-31T00:00:00Z' }] } }],
  ]

  it.each(table)('%s', (rule, bad, good) => {
    expect(rules(bad)).toContain(rule)
    expect(rules(good)).not.toContain(rule)
  })

  it('a resposta correta não tem achado nenhum', () => {
    expect(find({})).toEqual([])
  })

  it('o formulário com senha é crítico, e sem senha é alto', () => {
    const level = (secret: boolean) => find({ facts: { forms: [form('http://loja.example.com/e', secret)] } })[0]!.level
    expect([level(true), level(false)]).toEqual(['critico', 'serio'])
  })
})

describe('um aceite não esconde outro problema', () => {
  const places = (input: Case) => find(input).flatMap(({ rule, elements }) => elements.map(({ place }) => `${rule} ${place}`))

  it('o lugar diz o servidor, quando não é o da página, e o tipo do erro', () => {
    const java = '{"erro":"at com.loja.Pedido.salvar(Pedido.java:42)"}'
    const more = [api(java, { url: 'https://api.example.com/v1' }), api('SQLSTATE[42000]', { url: 'https://pag.example.com/v1' }), api('SQLSTATE[42000]', { url: `${SITE}/v1` })]
    expect(places({ more })).toEqual(['erro-interno GET api.example.com/v1, pilha de erro do Java', 'erro-interno GET pag.example.com/v1, erro do banco de dados', 'erro-interno GET /v1, erro do banco de dados'])
  })

  it('o lugar diz a página', () => {
    const headers = { 'content-security-policy': '' }
    expect(places({ headers })).toEqual(['csp-ausente página /conta', 'quadro página /conta'])
    expect(places({ url: `${SITE}/pedido/12`, headers })).toEqual(['csp-ausente página /pedido/*', 'quadro página /pedido/*'])
  })

  it('o problema mais grave aparece com a própria gravidade em qualquer ordem', () => {
    const cors = (origin: string, url: string) => api(null, { url: SITE + url, status: 200, headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' } })
    expect(find({ more: [cors('*', '/a'), cors('null', '/b')] }).map(({ rule, level }) => [rule, level])).toEqual([['cors-nulo', 'serio'], ['cors', 'moderado']])
    expect(find({ facts: { forms: [form('http://loja.example.com/busca'), form('http://loja.example.com/entrar', true)] } }).map(({ level }) => level)).toEqual(['critico', 'serio'])
  })
})

describe('uma página estranha não prende o aplicativo', () => {
  const quick = async (run: () => unknown, limit = 1000) => {
    const start = performance.now()
    await run()
    expect(performance.now() - start).toBeLessThan(limit)
  }

  it('nomes enormes e corpos repetidos', async () => {
    await quick(() => find({ facts: { storage: [{ where: 'localStorage', key: `token${'a'.repeat(1_000_000)}`, value: jwt() }], forms: [{ ...form('http://loja.example.com/e'), name: 'b'.repeat(1_000_000) }] } }))
    for (const text of ['at ', 'at a.', 'at a ', 'at a.b(', '<b>Warning</b>:']) await quick(() => find({ more: [api(text.repeat(65_536 / text.length))] }))
  })

  it('um script com milhares de linhas em branco, e a biblioteca dele ainda é achada', async () => {
    await quick(async () => {
      const { findings } = await findLibraries([{ url: '', content: `/*! jQuery v1.12.4 */${'\n'.repeat(200_000)}${'\t \n'.repeat(50_000)}var a` }], [])
      expect(findings.map(({ rule }) => rule)).toEqual(['biblioteca-jquery'])
    }, 3000)
  })

  it('para uma expressão regular no meio', () => {
    expect(within(50, () => /(a+)+$/.exec(`${'a'.repeat(60)}b`))).toBeNull()
    expect(within(50, () => 7)).toBe(7)
    expect(() => within(50, () => { throw new Error('outro') })).toThrow('outro')
  })

  it('milhares de versões falsas viram poucas', async () => {
    const { findings } = await findLibraries([{ url: '', content: Array.from({ length: 4000 }, (_, index) => `/*! jQuery v1.1.${index} */`).join('\n') }], [])
    expect(findings).toHaveLength(1)
    expect(findings[0]!.title.length).toBeLessThan(200)
  })
})

describe('bibliotecas com falha publicada', () => {
  const script = (version: string) => [{ url: `${SITE}/js/lib.js`, content: `/*! jQuery v${version} | (c) OpenJS Foundation */` }]

  it('jQuery 1.12.4 é apontado com o CVE e a versão que corrige', async () => {
    const { findings, date } = await findLibraries(script('1.12.4'), [])
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}/)
    expect(findings).toMatchObject([{ rule: 'biblioteca-jquery', title: expect.stringContaining('1.12.4') }])
    const elements = findings[0]!.elements
    expect(elements.map(({ evidence }) => evidence).join(' ')).toMatch(/CVE-\d{4}-\d+/)
    for (const { fix } of elements) expect(fix).toMatch(/Atualizar jquery para (3\.[5-9]|[4-9])[\d.]* ou mais nova/)
  })

  it('uma versão corrigida não é apontada', async () => {
    expect((await findLibraries(script('3.7.1'), [])).findings).toEqual([])
  })

  it.each(['bootstrap-4.3.1.bundle.min.js', 'jquery-3.5.0.slim.min.js'])('o resto do nome não vira parte da versão: %s', async (name) => {
    const fixed = await findLibraries([{ url: `${SITE}/js/${name}`, content: null }], [])
    expect(JSON.stringify(fixed.findings)).not.toMatch(/para (4\.3\.1|3\.5\.0) ou/)
  })

  it('o endereço do script aparece sem o que é da pessoa', async () => {
    const [mail, session] = [email(), token()]
    const { findings } = await findLibraries([{ url: `${SITE}/s;jsessionid=${session}/u/${mail}/jquery-1.12.4.min.js`, content: null }], [])
    expect(findings).toHaveLength(1)
    expect(JSON.stringify(findings)).not.toContain(mail)
    expect(JSON.stringify(findings)).not.toContain(session)
  })

  it('a versão que a página declara também vale, sem o texto do script', async () => {
    const { findings } = await findLibraries([], [{ name: 'jquery', version: '1.12.4' }])
    expect(findings.map(({ rule }) => rule)).toEqual(['biblioteca-jquery'])
    expect((await findLibraries([], [{ name: 'jquery', version: '3.7.1' }])).findings).toEqual([])
  })
})

// ---- Nada secreto sai nos achados

const request = (more: Partial<NetworkDetail> & { url: string }) =>
  ({ id: 1, method: 'GET', type: 'Document', status: 200, requestHeaders: {}, requestBody: null, responseHeaders: {}, responseBody: null, error: null, ...more }) as unknown as NetworkDetail

describe('nenhum valor secreto aparece nos achados', () => {
  const HTTP = 'http://loja.example.com'
  /** O defeito precisa ser achado, e o valor não pode vir junto. */
  const hides = (input: Case, ...values: string[]) => {
    const found = find(input)
    expect(found.length).toBeGreaterThan(0)
    const text = JSON.stringify(found)
    for (const value of values) {
      expect(text).not.toContain(value)
      expect(text).not.toContain(encodeURIComponent(value))
    }
  }

  it('parâmetros do endereço e dos pedidos', () => {
    const [secret, signed, document, number, mail] = [token(), jwt(), cpf(), card(), email()]
    hides({ url: `${PAGE}?token=${secret}&d=${document}&c=${number}`, more: [api(null, { url: `${SITE}/api?m=${encodeURIComponent(mail)}&x=${signed}`, status: 200 })] }, secret, signed, document, number, mail)
  })

  it('fragmento do endereço', () => {
    const [secret, document] = [token(), cpf()]
    hides({ url: `${PAGE}#access_token=${secret}&doc=${document}` }, secret, document)
    hides({ url: `${PAGE}#/entrar?token=${secret}` }, secret)
  })

  it('e-mail, CPF e código longo no caminho', () => {
    const [mail, document, id] = [email(), cpf(), randomUUID()]
    hides({ url: `${HTTP}/u/${mail}/${formatted(document)}/${id}` }, mail, formatted(document), id)
    hides({ url: `${HTTP}/u/${encodeURIComponent(mail)}/${document}` }, mail, document)
  })

  it('JWT no caminho', () => {
    const signed = jwt()
    hides({ url: `${HTTP}/redefinir/${signed}` }, signed)
  })

  it('identificador de sessão preso ao caminho', () => {
    const session = randomUUID().replaceAll('-', '').toUpperCase()
    hides({ url: `${HTTP}/app;jsessionid=${session}` }, session)
  })

  it('corpo de um erro', () => {
    const [secret, mail, document] = [token(), email(), cpf()]
    hides({ more: [api(`SQLSTATE[23000]: Duplicate '${mail}' ${document} ${secret}`)] }, secret, mail, document)
  })

  it('nome de um parâmetro', () => {
    const [mail, document] = [email(), cpf()]
    hides({ url: `${PAGE}?${mail}=${jwt()}&${document}=${jwt()}` }, mail, document)
  })

  it('e-mail no nome de uma chave do armazenamento, e o valor dela', () => {
    const [mail, signed] = [email(), jwt()]
    hides({ facts: { storage: [{ where: 'localStorage', key: `usuario:${mail}`, value: signed }] } }, mail, signed)
  })

  it('nome de cookie, token no nome de uma chave e código no nome de um parâmetro', () => {
    const [mail, document, signed] = [email(), cpf(), jwt()]
    hides({ facts: { cookies: [cookie({ name: `session_${mail}`, httpOnly: false }), cookie({ name: `auth_${document}`, httpOnly: false })] } }, mail, document)
    hides({ facts: { storage: [{ where: 'localStorage', key: `token_${signed}`, value: signed }] } }, signed)
    hides({ url: `${PAGE}?cpf_${document}=${jwt()}` }, document)
  })

  it('código curto no caminho', () => {
    hides({ url: `${HTTP}/reset/a8Fk29LmQ2` }, 'a8Fk29LmQ2')
    hides({ url: `${HTTP}/reset/x_12345678909` }, '12345678909')
    expect([`${HTTP}/reset/a8Fk29LmQ2`, `${HTTP}/u/${email()}`, `${HTTP}/r/${jwt()}`].every(hasSecretPath)).toBe(true)
    expect([`${HTTP}/pedido/123`, `${HTTP}/minha-conta/editar`, `${HTTP}/v2/index.html`].some(hasSecretPath)).toBe(false)
  })

  it('CPF formatado no nome de uma chave do armazenamento', () => {
    const document = formatted(cpf())
    hides({ facts: { storage: [{ where: 'sessionStorage', key: `carrinho:${document}`, value: jwt() }] } }, document)
  })

  it('e-mail no nome de um formulário', () => {
    const mail = email()
    hides({ facts: { forms: [{ action: 'http://loja.example.com/excluir', method: 'post', secret: false, name: `Excluir a conta de ${mail}` }] } }, mail)
  })

  it('endereço de conteúdo sem HTTPS e destino de formulário', () => {
    const [secret, mail] = [token(), email()]
    hides({ facts: { insecure: [{ url: `http://cdn.example.org/${mail}/a.js?token=${secret}`, active: true }], forms: [form(`http://loja.example.com/${mail}?senha=${secret}`, true)] } }, secret, mail)
  })

  it('a análise inteira não leva cookie, cabeçalho, script nem armazenamento', async () => {
    const [sessao, header, stored, inline] = [token(), token(), jwt(), token()]
    const report = await analyze({
      evaluate: async <T>(code: string) =>
        (code.includes('const inline')
          ? { url: `${PAGE}?sid=${sessao}`, loaded: `${PAGE}?sid=${sessao}`, metaCsp: [], forms: [], insecure: [], storage: [{ where: 'localStorage', key: 'auth_token', value: stored }], inline: [`var chave = '${inline}'\n/*! jQuery v1.12.4 */`] }
          : []) as T,
      network: [request({ url: `${PAGE}?sid=${sessao}`, responseHeaders: { 'content-type': 'text/html', 'set-cookie': `sessao=${sessao}`, authorization: `Bearer ${header}` } })],
      cookies: async () => [{ ...cookie({ secure: false, httpOnly: false }), value: sessao } as PageCookie],
      script: async () => null,
    })
    expect(report.findings.map(({ rule }) => rule)).toEqual(expect.arrayContaining(['cookie-httponly', 'token-no-armazenamento', 'segredo-no-endereco', 'biblioteca-jquery']))
    expect(report.url).toBe(PAGE)
    const text = JSON.stringify(report)
    for (const value of [sessao, header, stored, inline]) expect(text).not.toContain(value)
  })
})

describe('HTTPS em endereço local', () => {
  const TRANSPORT = ['sem-https', 'cookie-secure', 'hsts', 'senha-sem-https']
  const transport = (host: string, scheme = 'http') => {
    const url = `${scheme}://${host}:8080/x`
    return rules({ url, headers: { 'strict-transport-security': '' }, facts: { cookies: [cookie({ secure: false })], forms: [form(`http://${host}:8080/e`, true)] } }).filter((rule) => TRANSPORT.includes(rule))
  }

  it.each(['localhost', 'app.localhost', '127.0.0.1', '127.9.8.7', '10.1.2.3', '192.168.0.10', '172.16.0.1', '172.20.5.5', '172.31.255.255', '[::1]', 'impressora.local', 'homolog', 'srv.lan', 'app.corp', '169.254.1.2', '[fe80::1]'])('%s não vira falha de transporte', (host) => {
    expect(transport(host)).toEqual([])
    expect(transport(host, 'https')).toEqual([])
  })

  it.each(['172.32.0.1', '172.15.0.1', '11.0.0.1', 'loja.example.com', 'localhost.example.com', '10.example.com'])('%s vira', (host) => {
    expect(isLocal(host)).toBe(false)
    expect(transport(host).sort()).toEqual(['cookie-secure', 'sem-https', 'senha-sem-https'])
  })
})

// ---- Aceites

const today = localDay(new Date())
const day = (shift: number) => localDay(new Date(Date.now() + shift * 86_400_000))
const accept = (rule: string, elements: string[], more: Partial<Accepted> = {}): Accepted => ({ rule, title: rule, elements, reason: 'Conhecido', by: 'Ana', at: day(-30), ...more })

describe('aceitar um problema de segurança', () => {
  it('o texto da página não vira título nem imagem no relato', () => {
    const [problem] = toProblems(find({ facts: { forms: [{ ...form('http://loja.example.com/e'), name: 'x\n# Outro\n![a](https://e.co/a.png)' }] } }))
    expect(problemBugText({ ...problem!, step: 0, state: 'falha', total: 1 })).not.toMatch(/^(# Outro|!\[)/m)
  })

  it('uma verificação antiga, sem tipo, continua contando como acessibilidade', () => {
    expect(countProblems('acessibilidade', [{ id: 1, name: 'A', lastRun: { checked: [{}] } }]).tests).toBe(1)
    expect(countProblems('seguranca', [{ id: 1, name: 'A', lastRun: { checked: [{}] } }]).tests).toBe(0)
  })

  const found = (): SecurityFinding[] => find({ facts: { cookies: [cookie({ httpOnly: false })] } })
  const run = (accepted: Accepted[]) => judge(toProblems(found()), 'moderado', accepted, today)

  it('vale no último dia, volta a falhar vencido, e um lugar novo falha', () => {
    expect(run([accept('cookie-httponly', ['cookie sessao'], { until: today })])).toMatchObject([{ state: 'aceito' }])
    const old = run([accept('cookie-httponly', ['cookie sessao'], { until: day(-1) })])
    expect(old).toMatchObject([{ state: 'falha', accepted: { until: day(-1) } }])
    expect(problemsMessage(old, 'moderado', 'seguranca')).toContain('1 problema de segurança de gravidade média ou pior')
    const two = judge(toProblems(find({ facts: { cookies: [cookie({ httpOnly: false }), cookie({ name: 'auth', httpOnly: false })] } })), 'moderado', [accept('cookie-httponly', ['cookie sessao'])], today)
    expect(two.map(({ state, elements }) => [state, elements.map(({ place }) => place)])).toEqual([
      ['falha', ['cookie auth']],
      ['aceito', ['cookie sessao']],
    ])
  })

  it('o código exportado leva os mesmos aceites e gravidades, sem os de biblioteca', () => {
    const text = securityOptions({ impact: 'serio', accepted: [accept('quadro', ['página'], { until: '2027-01-31' }), accept('biblioteca-jquery', ['jquery 1.12.4, x'])] })
    expect(text).toBe('{ gravidades: ["critico","serio"], aceitos: [{"regra":"quadro","lugares":["página"],"motivo":"Conhecido","ate":"2027-01-31"}] }')
    expect(securityOptions({ impact: 'leve', accepted: [accept('biblioteca-jquery', ['x'])] })).not.toContain('aceitos')
  })
})

// ---- Código exportado, pasta do projeto e perfil

const open: Step = { action: 'abrir', url: 'http://127.0.0.1:1/loja' }
const check = (more: object = {}) => ({ action: 'ver-seguranca', impact: 'serio', ...more }) as LeafStep
const known = [accept('quadro', ['página'], { until: '2099-01-01' }), accept('biblioteca-jquery', ['jquery 1.12.4, x'])]
const flow = { uid: randomUUID(), name: 'Conferir tela', params: [], steps: [check({ accepted: known })] }
const use: Step = { action: 'usar', method: 'Conferir tela', values: {} }
const scenario = (steps: Step[]) => ({ feature: 'F', name: 'N', viewport: null, steps })
/** A vigia vem antes do primeiro passo. */
const watchesFirst = (code: string) => {
  const at = code.indexOf('vigiarSeguranca(page)')
  expect(at).toBeGreaterThan(0)
  expect(at).toBeLessThan(code.search(/page\.goto|navegador\.abrir\(/))
}

describe('o código avulso', () => {
  it('leva a verificação, os aceites e a vigia antes do primeiro passo', () => {
    const code = toPlaywright(scenario([open, check({ accepted: known })]))
    watchesFirst(code)
    expect(code).toContain("from './seguranca'")
    expect(code).toContain('"regra":"quadro"')
    expect(code).not.toContain('biblioteca-')
  })

  it('com o passo dentro de um fluxo também vigia desde o começo', () => {
    watchesFirst(toPlaywright(scenario([open, use]), [], [flow]))
  })

  it('um teste sem o passo não muda', () => {
    const steps: Step[] = [open, { action: 'ver-texto', value: 'x' }]
    expect(toPlaywright(scenario(steps), [], [flow])).toBe(toPlaywright(scenario(steps)))
    expect(toPlaywright(scenario(steps))).not.toMatch(/eguranca/)
  })
})

function content(steps: Step[], methods: ProjectContent['methods'] = []): ProjectContent {
  const test: ProjectTest = { uid: randomUUID(), feature: 'Acesso', name: 'Loja', steps: [open, ...steps], examples: null, tags: [], covers: [], viewport: null, folder: '', createdAt: '2026-12-23T10:00:00.000Z' }
  return { id: randomUUID(), name: 'Loja', tests: [test], screens: [], methods, suites: [], environments: [{ name: 'Um', site: 'http://127.0.0.1:1', api: '', data: [] }], data: [], login: null }
}
const options = () => ({ secrets: { get: () => '', set: () => {} }, copies: temp() })
const files = (dir: string, part = ''): string[] =>
  readdirSync(join(dir, part), { withFileTypes: true }).flatMap((item) => (item.isDirectory() ? files(dir, join(part, item.name)) : [join(part, item.name)]))
const read = (dir: string, end: string) => files(dir).filter((file) => file.endsWith(end) && !file.startsWith('core')).map((file) => readFileSync(join(dir, file), 'utf8')).join('\n')

describe('a pasta do projeto', () => {
  const create = (all: ProjectContent) => {
    const dir = temp()
    return { dir, folder: ProjectFolder.create(dir, all, options()) }
  }

  it('leva a base, a vigia e os aceites, e o passo volta como era', () => {
    const { dir } = create(content([check({ accepted: known })]))
    expect(existsSync(join(dir, 'core/seguranca.ts'))).toBe(true)
    const spec = read(dir, '.spec.ts')
    watchesFirst(spec)
    expect(spec).toContain('"regra":"quadro"')
    expect(spec).not.toContain('biblioteca-')
    expect(new ProjectFolder(dir, options()).read().content.tests[0]!.steps[1]).toEqual(check({ accepted: known }))
  })

  it('com o passo só em um fluxo, o teste vigia desde o começo', () => {
    const { dir } = create(content([use], [flow]))
    watchesFirst(read(dir, '.spec.ts'))
    expect(read(dir, '.ts')).toContain('await verSeguranca(page')
  })

  it('sem o passo não há nada de segurança, e a base sai quando o passo sai', () => {
    const plain = create(content([{ action: 'ver-texto', value: 'x' }]))
    expect(existsSync(join(plain.dir, 'core/seguranca.ts'))).toBe(false)
    expect(read(plain.dir, '.ts')).not.toMatch(/eguranca\(/)
    const { dir, folder } = create(content([check()]))
    folder.update((all) => ({ ...all, tests: all.tests.map((item) => ({ ...item, steps: [open] })) }))
    expect(existsSync(join(dir, 'core/seguranca.ts'))).toBe(false)
  })
})

describe('o perfil e o editor', () => {
  const stores: Store[] = []
  const store = () => {
    const next = new Store(temp())
    stores.push(next)
    return next
  }
  const profile = () => {
    const source = store()
    source.addTest({ feature: 'Acesso', name: 'Segurança', steps: [open, check({ accepted: known })], viewport: null })
    return exportProfile(source)
  }
  afterAll(() => stores.forEach((item) => item.close()))

  it('o passo vai e volta, com os aceites', () => {
    const file = profile()
    expect(Object.keys(unzipSync(file))).toContain('testes/seguranca.ts')
    const other = store()
    expect(importProfile(other, file).summary.tests).toBe(1)
    expect(other.tests()[0]!.steps[1]).toEqual(check({ accepted: known }))
  })

  it.each([
    ['gravidade inexistente', check({ impact: 'grave' })],
    ['sem gravidade', check({ impact: undefined })],
    ['aceite sem motivo', check({ accepted: [accept('quadro', ['página'], { reason: '' })] })],
    ['aceite sem lugar', check({ accepted: [accept('quadro', [])] })],
    ['aceite que não é lista', check({ accepted: 'tudo' })],
  ])('um passo inválido é recusado: %s', (_, step) => {
    const zip = unzipSync(profile())
    const data = JSON.parse(strFromU8(zip['perfil.json']!))
    data.testes[0].steps[1] = step
    const other = store()
    expect(() => importProfile(other, zipSync({ ...zip, 'perfil.json': strToU8(JSON.stringify(data)) }))).toThrow()
    expect(other.tests()).toEqual([])
  })

  it('o editor recusa gravidade errada e aceite sem motivo', () => {
    expect(checkSteps([open, check()])[1]).toEqual(check())
    expect(() => checkSteps([open, check({ impact: 'x' })])).toThrow('gravidade')
    expect(() => checkSteps([open, check({ accepted: [accept('quadro', ['página'], { reason: ' ' })] })])).toThrow('motivo')
  })
})
