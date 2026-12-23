// Regras da análise de segurança. Só leem o que o navegador já recebeu: nada aqui faz um pedido.
// O projeto exportado leva este arquivo inteiro, então ele não importa nada.

export type SecurityLevel = 'critico' | 'serio' | 'moderado' | 'leve'

/** Resposta que a página recebeu. O tipo é o do navegador, como "document" ou "xhr". */
export interface PageResponse {
  url: string
  method: string
  type: string
  status: number | null
  headers: Record<string, string>
  body: string | null
}

export interface PageCookie {
  name: string
  secure: boolean
  httpOnly: boolean
  sameSite: string
}

export interface PageState {
  url: string
  /** Regra de conteúdo escrita na própria página. */
  metaCsp: string[]
  /** Regra de referência escrita na própria página, que vale mais que a do cabeçalho. */
  metaReferrer?: string
  forms: { action: string; method: string; secret: boolean; name: string }[]
  /** Endereços sem HTTPS que a página pede para carregar. */
  insecure: { url: string; active: boolean }[]
  storage: { where: string; key: string; value: string }[]
}

export interface PageFacts extends PageState {
  responses: PageResponse[]
  cookies: PageCookie[]
}

export interface SecurityFinding {
  rule: string
  /** Referência do problema, como "CWE-319". */
  standard: string
  level: SecurityLevel
  title: string
  why: string
  elements: { place: string; evidence: string; fix: string }[]
}

const HIDDEN = '(oculto)'
const parse = (url: string, base?: string): URL | null => {
  try {
    return new URL(url, base)
  } catch {
    return null
  }
}

/** Computador da própria pessoa ou rede interna: ali não ter HTTPS é o esperado. */
export function isLocal(host: string): boolean {
  const name = host.replace(/^\[|\]$/g, '').toLowerCase()
  return (
    // Um nome sem ponto só existe dentro de uma rede.
    /^[\w-]+$/.test(name) ||
    /^(localhost|::1|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|f[cd][\da-f]{2}:.*|fe[89ab][\da-f]:.*)$/.test(name) ||
    /\.(localhost|local|test|internal|intranet|lan|home|corp)$/.test(name)
  )
}

/** Mesmo site: o servidor da página e os irmãos dele. O que é de terceiros não é culpa de quem fez a página. */
function siteOf(host: string): string {
  if (/^[\d.]+$|:/.test(host)) return host
  const parts = host.split('.')
  const size = parts.length > 2 && parts.at(-1)!.length === 2 && parts.at(-2)!.length <= 3 ? 3 : 2
  return parts.slice(-size).join('.')
}

/** Um código curto, com maiúsculas, minúsculas e números, como o de um link de troca de senha. */
const MIXED = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])[\w+=-]{8,}$/
/** Caminho sem o que muda a cada registro, para um problema aceito continuar o mesmo. */
const placeOf = (path: string): string =>
  path
    .split('/')
    .map((part) => part.replace(/;.*$/s, (extra) => extra.replace(/=[^;]*/g, '=*')))
    .map((part) => (/^\d+$|^[\da-f-]{16,}$|^(?=.*\d)[\w-]{20,}$|^[a-z]{32,}$|\d{7}|%40|@|eyJ[\w-]+\./i.test(part) || MIXED.test(part) || personal(part) ? '*' : part))
    .join('/')

const SECRET = /(^|[-_.])((access|refresh|id|auth|session|bearer|user|login|reset|api)?token|jwt|senha|password|passwd|pwd|pass|secret|api[-_]?key|session[-_]?id|sid|jsessionid|phpsessid)$/
const TOKEN_KEY = /token|jwt|senha|password|secret|credential/
const NOT_TOKEN = /csrf|xsrf|expir|recaptcha|(^|[-_.])(type|at|time|timestamp|scope|count|device|push|fcm|next|page|cursor|continuation|sync)([-_.]|$)/
/** "resetToken" e "reset_token" são o mesmo nome. */
const words = (name: string) => name.replace(/([a-z\d])([A-Z])/g, '$1_$2').toLowerCase()
const isSecret = (name: string) => SECRET.test(words(name)) && !NOT_TOKEN.test(words(name))
const JWT = /^(?:Bearer\s+)?"?eyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]*"?$/

const repeated = (text: string) => /^(\w)\1+$/.test(text)
function isCpf(text: string): boolean {
  const digits = text.replace(/[.\s-]/g, '')
  if (!/^\d{11}$/.test(digits) || repeated(digits)) return false
  const check = (size: number) => (([...digits.slice(0, size)].reduce((sum, digit, index) => sum + Number(digit) * (size + 1 - index), 0) * 10) % 11) % 10
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10])
}
function isCard(text: string): boolean {
  const digits = text.replace(/[\s-]/g, '')
  // Só os começos e os tamanhos das bandeiras: a conta sozinha aceita um em cada dez números.
  if (!/^(4\d{12}(\d{3})?|5[1-5]\d{14}|2[2-7]\d{14}|3[47]\d{13}|6[0-5]\d{14})$/.test(digits) || repeated(digits)) return false
  const sum = [...digits].reverse().reduce((total, digit, index) => {
    const value = Number(digit) * (index % 2 ? 2 : 1)
    return total + (value > 9 ? value - 9 : value)
  }, 0)
  return sum % 10 === 0
}
/** Nome escolhido por quem fez a página, que pode trazer o e-mail, o código ou o token da pessoa. */
const safeName = (name: string) =>
  name
    .slice(0, 200)
    .replace(/\s+/g, ' ')
    .replace(/eyJ[\w-]{5,}(\.[\w-]*)*/g, '*')
    .replace(/[^\s:|/=]*(@|%40)[^\s:|/]*/gi, '*')
    .replace(/\d[\d.\s/-]{3,}\d/g, '*')
    .replace(/[\da-z]{16,}/gi, (part) => (/\d/.test(part) ? '*' : part))
    .slice(0, 60)
const isEmail = (text: string) => /^[^\s@/]+@[\w-]+(\.[\w-]+)+$/.test(text)

/** Que dado pessoal um valor é, quando dá para saber pelo próprio valor. */
function personal(value: string): { name: string; level: SecurityLevel } | null {
  if (isCpf(value)) return { name: 'CPF', level: 'serio' }
  if (isCard(value)) return { name: 'Número de cartão', level: 'critico' }
  if (isEmail(value)) return { name: 'E-mail', level: 'moderado' }
  return null
}

const SESSION_NAME = /sess|(^|[-_.])sid($|[-_.])|auth|token|jwt|login|logged_in|remember|identity|^connect\.|^\.aspnet(core)?\.(cookies|applicationcookie)/i
const NOT_SESSION = /csrf|xsrf|^_ga|^_gid|analytics|consent|antiforgery/i

const ERRORS: [RegExp, string][] = [
  [/\bat (?:[\w$]{1,80}\.){1,20}[\w$<>]{1,80}\([\w$]{1,80}\.java(?::\d+)?\)/, 'pilha de erro do Java'],
  [/Traceback \(most recent call last\):/, 'pilha de erro do Python'],
  [/\bat [\w.<>[\]`]{1,300}\([^()\n]{0,300}\) in [^\n]{1,300}:line \d+/, 'pilha de erro do .NET'],
  [/<b>(?:Fatal error|Warning|Parse error)<\/b>:.{0,300} on line <b>\d+/s, 'erro do PHP'],
  [/\bat [\w.<>]{1,120}(?: [\w.<>[\]]{1,120}){0,4} \((?:\/|[A-Z]:\\|file:)[^()\n]{1,300}\.[cm]?[jt]s:\d+:\d+\)/, 'pilha de erro do Node.js'],
  [/SQLSTATE\[\w+\]|\bORA-\d{5}\b|You have an error in your SQL syntax|Unclosed quotation mark after|PG::\w+Error|org\.postgresql\.util\.PSQLException/, 'erro do banco de dados'],
]

/** Diretivas de uma CSP. A primeira vale quando uma se repete. */
function directives(policy: string): Map<string, string[]> {
  const all = new Map<string, string[]>()
  for (const item of policy.split(';')) {
    const [name = '', ...values] = item.trim().split(/\s+/)
    if (name && !all.has(name.toLowerCase())) all.set(name.toLowerCase(), values)
  }
  return all
}

/** Origem que aceita qualquer servidor. */
const OPEN = /^(\*|https?:|(https?:\/\/|)\*(:\*|:\d+)?\/?)$/
/** O que deixa passar scripts de fora em uma CSP. */
function cspGaps(policy: string): string[] {
  const all = directives(policy)
  const scripts = all.get('script-src') ?? all.get('default-src')
  if (!scripts) return ['não limita os scripts']
  const list = scripts.map((value) => value.toLowerCase())
  const strict = list.includes("'strict-dynamic'")
  const signed = scripts.some((value) => /^'(nonce-|sha(256|384|512)-)/i.test(value))
  return [
    ...(list.includes("'unsafe-inline'") && !signed && !strict ? ["'unsafe-inline' aceita um script escrito na página"] : []),
    ...(list.includes("'unsafe-eval'") ? ["'unsafe-eval' aceita texto executado como código"] : []),
    ...(strict ? [] : list.filter((value) => OPEN.test(value) || value === 'data:').map((value) => `${value} aceita scripts de qualquer lugar`)),
  ]
}

/** Só cabeçalhos em minúsculas: cada navegador entrega de um jeito. */
const lower = (headers: Record<string, string>) => Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]))

/** Resposta principal da página. Uma rota de aplicativo muda o endereço sem trazer outra. */
export function pageResponse<T extends Pick<PageResponse, 'type' | 'url' | 'status'>>(responses: T[], loaded: string): T | undefined {
  const plain = (url: string) => url.replace(/#.*$/s, '')
  return responses.findLast(({ type, url, status }) => /^document$/i.test(type) && plain(url) === plain(loaded) && status !== null && !(status >= 300 && status < 400))
}

/** Servidor e caminho, sem nenhum valor que o endereço traga. */
export function safeUrl(url: string): string {
  const at = parse(url)
  return at ? `${at.origin}${placeOf(at.pathname)}` : ''
}

/** Endereço com um dado de pessoa ou um código secreto no caminho. O número de um registro não conta. */
export const hasSecretPath = (url: string): boolean =>
  (parse(url)?.pathname ?? '').split('/').some((part) => /@|%40|eyJ[\w-]+\./i.test(part) || MIXED.test(part) || personal(part) !== null || /^(?=.*\d)[\da-z]{24,}$/i.test(part))

/** Endereços do mesmo site que a página usou. Um cookie pode valer só para o caminho de um deles. */
export function siteUrls(page: string, responses: Pick<PageResponse, 'url'>[]): string[] {
  const site = siteOf(parse(page)?.hostname ?? '')
  const all = responses.flatMap(({ url }) => {
    const at = parse(url)
    return at && siteOf(at.hostname) === site ? [at.origin + at.pathname] : []
  })
  return [...new Set([page, ...all])].slice(0, 40)
}

/** Os achados, do pior para o mais leve. Nenhum valor de cookie, token, senha ou dado pessoal sai daqui. */
export function findSecurity(facts: PageFacts, loaded: string): SecurityFinding[] {
  const page = parse(loaded)
  if (!page || !/^https?:$/.test(page.protocol)) throw new Error('Só dá para analisar uma página http ou https.')
  const secure = page.protocol === 'https:'
  const local = isLocal(page.hostname)
  const site = siteOf(page.hostname)
  const own = facts.responses.filter(({ url }) => siteOf(parse(url)?.hostname ?? '') === site)
  const main = pageResponse(facts.responses, loaded)
  if (!main) throw new Error('A resposta desta página não está mais na memória. Recarregue a página e analise de novo.')
  const headers = lower(main.headers)
  const found = new Map<string, SecurityFinding>()
  const add = (rule: string, level: SecurityLevel, standard: string, title: string, why: string, place: string, evidence: string, fix: string) => {
    const finding = found.get(rule) ?? { rule, standard, level, title, why, elements: [] }
    if (!finding.elements.some((element) => element.place === place)) finding.elements.push({ place, evidence, fix })
    found.set(rule, finding)
  }
  /** Servidor e caminho, sem nenhum valor do endereço. */
  const clean = (url: string) => {
    const at = parse(url, page.href)
    return at ? `${at.origin}${placeOf(at.pathname)}` : ''
  }

  const here = `página ${placeOf(page.pathname)}`
  /** Servidor quando não é o da página: dois servidores podem ter o mesmo caminho. */
  const where = (url: URL) => (url.host === page.host ? '' : url.host)
  const sent = headers['content-security-policy']
  // Cada política restringe mais: basta uma ser forte.
  const policies = [...(sent ? sent.split(/,|\n/) : []), ...facts.metaCsp].filter((policy) => policy.trim())
  /** O navegador troca sozinho os pedidos desta página para HTTPS. */
  const upgraded = policies.some((policy) => directives(policy).has('upgrade-insecure-requests'))

  // ---- Transporte ----
  if (!secure && !local)
    add('sem-https', 'serio', 'CWE-319', 'Página sem HTTPS', 'Quem estiver na mesma rede consegue ler e mudar tudo o que passa entre a pessoa e o site.', here, clean(page.href), 'Servir o site em HTTPS e levar para lá quem abrir em HTTP.')
  for (const { action, method, secret, name } of facts.forms) {
    const to = parse(action, page.href)
    if (to?.protocol !== 'http:' || isLocal(to.hostname) || upgraded) continue
    add(secret ? 'senha-sem-https' : 'formulario-sem-https', secret ? 'critico' : 'serio', 'CWE-319', secret ? 'Senha enviada sem HTTPS' : 'Formulário enviado sem HTTPS', 'O que a pessoa preenche viaja aberto pela rede.', `formulário ${safeName(name) || placeOf(to.pathname)}`, `${method.toUpperCase()} ${clean(to.href)}`, 'Enviar o formulário para um endereço em HTTPS.')
  }
  if (secure && !upgraded)
    for (const { url, active } of facts.insecure) {
      const to = parse(url)
      if (!to || isLocal(to.hostname)) continue
      add(active ? 'conteudo-misto-ativo' : 'conteudo-misto', active ? 'serio' : 'moderado', 'CWE-319', active ? 'Script ou quadro pedido sem HTTPS' : 'Imagem ou mídia pedida sem HTTPS', active ? 'Quem estiver na rede consegue trocar o código que a página executa. O navegador costuma bloquear, e a parte que depende dele para de funcionar.' : 'Quem estiver na rede vê e consegue trocar este conteúdo.', clean(url), clean(url), 'Usar o endereço em HTTPS.')
    }

  // ---- Cabeçalhos da página ----
  const html = /html/i.test(headers['content-type'] ?? 'text/html')
  // O aviso não vale para um endereço só de números.
  if (secure && !local && !/^[\d.]+$|^\[/.test(page.hostname)) {
    const age = Number(/max-age\s*=\s*"?(\d+)/i.exec(headers['strict-transport-security'] ?? '')?.[1] ?? 0)
    if (age < 15_552_000)
      add('hsts', 'leve', 'CWE-319', 'HTTPS não é exigido nas próximas visitas', 'Sem esse aviso, o navegador ainda aceita abrir o site em HTTP, e o primeiro acesso pode ser desviado.', page.host, headers['strict-transport-security'] ? `Strict-Transport-Security: ${headers['strict-transport-security'].slice(0, 200)}` : 'Strict-Transport-Security ausente', 'Enviar Strict-Transport-Security com max-age de pelo menos 180 dias (15552000).')
  }
  if (html) {
    if (!policies.length)
      add('csp-ausente', 'moderado', 'CWE-693', 'Sem política de conteúdo (CSP)', 'Se alguém conseguir escrever um script na página, nada impede o navegador de executá-lo.', here, 'Content-Security-Policy ausente', "Enviar Content-Security-Policy com script-src limitado, de preferência com nonce, como script-src 'self' 'nonce-...'.")
    else {
      const gaps = policies.map(cspGaps)
      if (gaps.every((list) => list.length))
        for (const gap of gaps.toSorted((a, b) => a.length - b.length)[0]!)
          add('csp-fraca', 'moderado', 'CWE-693', 'Política de conteúdo (CSP) com brecha', 'A política existe, mas ainda deixa entrar script de quem atacar a página.', `${here}: ${gap}`, `Content-Security-Policy: ${gap}`, 'Trocar a brecha por nonce ou hash nos scripts da página e pela lista dos servidores usados.')
    }
    const ancestors = (sent ?? '').split(/,|\n/).flatMap((policy) => directives(policy).get('frame-ancestors')?.join(' ') ?? [])
    const framing = ancestors.some((list) => !list.split(' ').some((value) => OPEN.test(value.toLowerCase())))
    // Com frame-ancestors, o navegador ignora X-Frame-Options.
    const frame = ancestors.length ? '' : (headers['x-frame-options'] ?? '')
    if (!framing && !/^\s*(deny|sameorigin)\b/i.test(frame))
      add('quadro', 'moderado', 'CWE-1021', 'Outro site pode abrir esta página dentro dele', 'Um site falso consegue pôr a página invisível por cima da dele e fazer a pessoa clicar sem saber.', here, ancestors.length ? `frame-ancestors ${ancestors[0]!.slice(0, 100)}` : frame ? `X-Frame-Options: ${frame.slice(0, 100)}, que o navegador ignora` : 'frame-ancestors e X-Frame-Options ausentes', "Enviar Content-Security-Policy com frame-ancestors 'self', ou a lista de quem pode.")
    const referrer = (facts.metaReferrer || headers['referrer-policy'] || '').toLowerCase().split(/,|\n/).at(-1)!.trim()
    if (referrer === 'unsafe-url' || referrer === 'no-referrer-when-downgrade')
      add('referencia', 'leve', 'CWE-200', 'O endereço completo vai para outros sites', 'Cada link ou imagem de fora recebe o endereço desta página, com o que houver nele.', here, `Referrer-Policy: ${referrer}`, 'Usar strict-origin-when-cross-origin.')
  }

  for (const response of own) {
    const all = lower(response.headers)
    const url = parse(response.url)!
    const mainPage = response === main
    const at = mainPage ? here : `${response.method} ${where(url)}${placeOf(url.pathname)}`
    const loadedFine = response.status !== null && response.status >= 200 && response.status < 300
    // O tipo só engana o navegador em páginas, scripts e estilos.
    if (loadedFine && (mainPage ? html : /^(script|stylesheet)$/i.test(response.type)) && (all['x-content-type-options'] ?? '').split(/,|\n/)[0]!.trim().toLowerCase() !== 'nosniff')
      add('nosniff', 'leve', 'CWE-693', 'O navegador pode adivinhar o tipo do arquivo', 'Um arquivo enviado por alguém pode acabar executado como script.', mainPage ? here : `${response.type.toLowerCase() === 'script' ? 'scripts' : 'estilos'}${where(url) && ` de ${where(url)}`}`, `X-Content-Type-Options ausente em ${clean(response.url)}`, 'Enviar X-Content-Type-Options: nosniff.')
    const origin = (all['access-control-allow-origin'] ?? '').trim()
    if (/^true$/i.test((all['access-control-allow-credentials'] ?? '').trim()) && (origin === '*' || origin === 'null'))
      add(origin === 'null' ? 'cors-nulo' : 'cors', origin === 'null' ? 'serio' : 'moderado', 'CWE-942', origin === 'null' ? 'API entrega dados com login a um site isolado' : 'API aberta a qualquer site junto com o login', origin === 'null' ? 'Um site qualquer consegue ler a resposta usando o login da pessoa, a partir de um quadro isolado.' : 'O navegador recusa esta combinação. Ela mostra que a API pretende aceitar qualquer site com o login da pessoa.', at, `Access-Control-Allow-Origin: ${origin} com Access-Control-Allow-Credentials: true`, 'Responder só para os sites que usam a API, escritos em uma lista.')
    for (const name of ['server', 'x-powered-by', 'x-aspnet-version', 'x-aspnetmvc-version'])
      if (/\d+\.\d+/.test(all[name] ?? '') || (name.startsWith('x-aspnet') && all[name]))
        add('versao-servidor', 'leve', 'CWE-200', 'O servidor conta a versão que usa', 'Quem ataca procura direto as falhas publicadas daquela versão.', `cabeçalho ${name}`, `${name}: ${all[name]!.slice(0, 100)}`, 'Tirar a versão do cabeçalho na configuração do servidor.')
    if (response.body && !/^(script|stylesheet)$/i.test(response.type))
      for (const [pattern, name] of ERRORS)
        if (pattern.test(response.body))
          // O trecho não aparece: ele pode trazer dados de uma pessoa ou do banco.
          add('erro-interno', 'moderado', 'CWE-209', 'Detalhe interno de erro na resposta', 'A resposta mostra como o sistema é por dentro, o que ajuda quem ataca.', `${at}, ${name}`, `${response.method} ${clean(response.url)} devolveu ${name}`, 'Responder uma mensagem simples e guardar o detalhe só no registro do servidor.')
  }

  // ---- Endereços ----
  const addresses = [{ url: page.href, method: 'GET', main: true }, { url: facts.url, method: 'GET', main: true }, ...facts.responses.filter(({ type }) => /^(document|xhr|fetch)$/i.test(type)).map(({ url, method }) => ({ url, method, main: false }))]
  for (const { url, method, main: isPage } of addresses) {
    const at = parse(url)
    if (!at) continue
    const params = [...at.searchParams, ...(isPage ? new URLSearchParams(at.hash.replace(/^#[^?]*\?|^#\/?/, '')) : [])]
    for (const [name, value] of params) {
      if (!value) continue
      const secret = isSecret(name) || JWT.test(value)
      const seen = personal(value)
      // Um código comum de outro site pode ter a mesma forma de um cartão.
      const data = seen?.level === 'critico' && siteOf(at.hostname) !== site && !/car[dt]|pan|numero/i.test(name) ? null : seen
      if (!secret && !data) continue
      const kind = secret ? 'Senha ou token' : data!.name
      const shown = personal(name) ? HIDDEN : safeName(name)
      add(secret ? 'segredo-no-endereco' : `dado-no-endereco-${data!.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, '-')}`, secret ? 'serio' : data!.level, 'CWE-598', `${kind} no endereço`, 'O endereço fica no histórico do navegador e nos registros do servidor. Quem tiver acesso a eles vê o valor.', `parâmetro ${shown}`, `${method} ${clean(url)}?${shown}=${HIDDEN}`, secret ? 'Enviar no corpo do pedido ou em um cookie protegido.' : 'Enviar no corpo do pedido ou usar um código interno no endereço.')
    }
  }

  // ---- Cookies e armazenamento ----
  for (const { name, secure: only, httpOnly, sameSite } of facts.cookies) {
    if (!SESSION_NAME.test(name) || NOT_SESSION.test(name)) continue
    const shown = safeName(name)
    if (!only && !local)
      add('cookie-secure', 'moderado', 'CWE-614', 'Cookie de login aceito sem HTTPS', 'Em um acesso por HTTP, o cookie viaja aberto e quem estiver na rede entra como a pessoa.', `cookie ${shown}`, `${shown}=${HIDDEN}, sem Secure`, 'Marcar o cookie com Secure.')
    if (!httpOnly)
      add('cookie-httponly', 'moderado', 'CWE-1004', 'Scripts conseguem ler o cookie de login', 'Um script malicioso na página copia o cookie e entra como a pessoa.', `cookie ${shown}`, `${shown}=${HIDDEN}, sem HttpOnly`, 'Marcar o cookie com HttpOnly.')
    if (/^(none|no_restriction)$/i.test(sameSite))
      add('cookie-samesite', 'leve', 'CWE-1275', 'Cookie de login enviado a partir de outros sites', 'Outro site consegue fazer um pedido em nome da pessoa. Só faz sentido quando o sistema é usado dentro de outros sites.', `cookie ${shown}`, `${shown}=${HIDDEN}, SameSite=None`, 'Usar SameSite=Lax ou Strict.')
  }
  for (const { where, key, value } of facts.storage) {
    const token = JWT.test(value.trim()) || /"(?:access|refresh|id)?_?token"\s*:\s*"[^"]{16,}"/i.test(value) || (TOKEN_KEY.test(words(key)) && !NOT_TOKEN.test(words(key)) && value.length >= 16)
    if (!token) continue
    const shown = safeName(key)
    add('token-no-armazenamento', 'moderado', 'CWE-922', 'Token guardado onde qualquer script lê', 'Um script malicioso na página copia o token e usa o sistema como a pessoa, mesmo depois de ela fechar o navegador.', `${where} ${shown}`, `${where}: ${shown}=${HIDDEN}`, 'Guardar o token em um cookie HttpOnly, ou só na memória da página.')
  }

  const order: SecurityLevel[] = ['critico', 'serio', 'moderado', 'leve']
  return [...found.values()].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level))
}

/** Roda na página e só lê: o que ela já tem escrito e guardado. */
export const READ_PAGE = `(() => {
  const roots = [document]
  for (const root of roots) for (const element of root.querySelectorAll('*')) if (element.shadowRoot) roots.push(element.shadowRoot)
  const all = (selector) => roots.flatMap((root) => [...root.querySelectorAll(selector)])
  // Um campo chamado "getAttribute" esconde a função do próprio formulário.
  const attribute = (element, name) => (Element.prototype.getAttribute.call(element, name) ?? '').slice(0, 4000)
  const absolute = (url) => { try { return new URL(url, document.baseURI).href } catch { return '' } }
  const storage = (where) => { try { return Object.entries({ ...window[where] }).slice(0, 200).map(([key, value]) => ({ where, key: key.slice(0, 200), value: String(value).slice(0, 4000) })) } catch { return [] } }
  const insecure = [
    ...all('script[src], iframe[src]').map((element) => ({ url: absolute(attribute(element, 'src')), active: true })),
    ...all('link[rel~="stylesheet"][href]').map((element) => ({ url: absolute(attribute(element, 'href')), active: true })),
    ...all('img[src], audio[src], video[src], source[src]').map((element) => ({ url: absolute(attribute(element, 'src')), active: false })),
  ].filter(({ url }) => /^http:/i.test(url)).slice(0, 200)
  return {
    url: location.href,
    loaded: performance.getEntriesByType('navigation')[0]?.name ?? location.href,
    metaCsp: all('meta[http-equiv]').filter((element) => /^content-security-policy$/i.test(attribute(element, 'http-equiv'))).map((element) => attribute(element, 'content')),
    metaReferrer: all('meta[name="referrer" i]').map((element) => attribute(element, 'content')).at(-1) ?? '',
    forms: all('form').slice(0, 100).map((form) => ({ action: absolute(attribute(form, 'action') || location.href), method: attribute(form, 'method') || 'get', secret: !!Element.prototype.querySelector.call(form, 'input[type=password]'), name: (attribute(form, 'aria-label') || attribute(form, 'id') || attribute(form, 'name')).slice(0, 200) })),
    insecure,
    storage: [...storage('localStorage'), ...storage('sessionStorage')],
  }
})()`
