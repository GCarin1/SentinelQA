import { cleanApp } from './app-bug'
import { isCnpj, isCpf } from './documents'
import { coverFields, isOwnField, MASK, valueEnd } from './mask-fields'
import { coverCards, coverCellphones, isCard, ORDER } from './personal-numbers'
import type { AppEvidence, BugItem, Evidence, NetworkDetail } from './types'

export { MASK }

const SECRET_KEY =
  /^(proxy-)?authorization$|^(set-)?cookie$|api[-_]?key|private[-_]?key|token|secret|passw(or)?d|passphrase|passcode|(^|[-_])pwd|^(pass|otp|pin|jwt|sid|session)$|^x-(auth|session)|senha|telefone|celular|credential|session[-_]?id|csrf|xsrf|^(cpf|cnpj|rg|cvv|cvc|e-?mail|phone)$|card[-_]?number|numero[-_]?cartao/i
/** Nome de um campo cujo valor não pode sair, entre os conhecidos e os da pessoa. */
const isSecret = (key: string): boolean => SECRET_KEY.test(key) || isOwnField(key)

const NAMES = 'token|secret|senha|password|passwd|passphrase|pwd|api[-_]?key|private[-_]?key|session[-_]?id|cpf|cnpj'
const JSON_NAMES = `${NAMES}|authorization|cookie|e-?mail|telefone|celular`

type Replacement = string | ((found: string, ...groups: string[]) => string)
const PATTERNS: [RegExp, Replacement][] = [
  // Campo de formulário, como o token escondido de uma página
  [
    /<(?:input|meta)\b(?:"[^"]*"|'[^']*'|[^>"'])*(?:>|["'][^"']*$|$)/gi,
    (tag) =>
      [...tag.matchAll(/\s(?:name|id|type|autocomplete)\s*=\s*["']?([^"'\s>]+)/gi)].some(([, name]) => SECRET_KEY.test(name!)) ||
      [...tag.matchAll(/\s(?:name|id|placeholder|aria-label|title)\s*=\s*(?:"([^"]*)|'([^']*)|([^"'\s>]+))/gi)].some(([, a, b, c]) => isOwnField(a ?? b ?? c!))
        ? tag.replace(/(\s(?:value|content)\s*=\s*)(?:"[^"]*"?|'[^']*'?|[^\s>]+)/gi, `$1"${MASK}"`)
        : tag,
  ],
  // Formulário com arquivos: o nome vem em uma linha e o valor depois de uma linha vazia
  [
    /(form-data;[^\r\n]*?\bname="([^"\r\n]*)"[^\r\n]*(?:\r?\n[^\r\n]+)*\r?\n\r?\n)([\s\S]*?)(?=\r?\n--|$)/gi,
    (all, head, name) => (isSecret(name!) ? head + MASK : all),
  ],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, `$1 ${MASK}`],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, MASK],
  [/\b(?:sk|pk|ghp|gho|ghs|xox[abp])[-_][A-Za-z0-9_-]{12,}/g, MASK],
  // O texto antes de cada nome é conferido para um conteúdo longo não ser relido a cada letra.
  [/(?<![\w.%+-])[\w.%+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/g, MASK],
  [/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, MASK],
  [/\b[\dA-Z]{2}\.[\dA-Z]{3}\.[\dA-Z]{3}\/[\dA-Z]{4}-\d{2}\b/g, MASK],
  // Os três dígitos depois do cartão só fazem parte dele quando o número inteiro confere.
  [/\b((?:\d{4}[ -]){3}\d{4})([ -]\d{3})?\b/g, (_all, card, tail) => (tail && !isCard((card! + tail).replace(/\D/g, '')) ? MASK + tail : MASK)],
  // CPF ou CNPJ sem pontuação: só quando os dígitos verificadores conferem, para não esconder outros números
  [/(?<!\d)(?:\d{14}|\d{11})(?!\d)/g, (digits) => (isCpf(digits) || isCnpj(digits) ? MASK : digits)],
  // Telefone fixo, ou sem DDD, ao lado do nome do campo. "No celular: a tela travou" não é um número.
  [/((?:telefone|celular)[\w-]{0,40}(?: [\p{L}.º]{1,20}){0,2}(?:["']?\s*[=:]\s*["']?|", valor: |" com "))[+(\d][\d\s().+-]{5,30}\d/giu, `$1${MASK}`],
  // "chave": "valor" em JSON cortado ou embutido em outro texto
  [new RegExp(`("[\\w-]*(?:${JSON_NAMES})[\\w-]*"\\s*:\\s*")(?:[^"\\\\]|\\\\.)*`, 'gi'), `$1${MASK}`],
  // O mesmo, em JSON guardado dentro de um texto de outro JSON
  [new RegExp(`(\\\\"[\\w-]*(?:${JSON_NAMES})[\\w-]*\\\\"\\s*:\\s*\\\\")[^"\\\\]*`, 'gi'), `$1${MASK}`],
  // <senha>valor</senha> em XML
  [new RegExp(`(<[\\w:.-]*(?:${JSON_NAMES})[\\w.-]*(?:\\s[^<>]*)?>)[^<]+(?=</)`, 'gi'), `$1${MASK}`],
  // Parâmetro de endereço
  [/([?&])([^=&?#\s"'<>]+)=([^&#\s"'<>]+)/g, (all, start, key) => (isSecret(decodeURIComponentSafe(key!)) || (key === 'code' && all.length > 22) ? `${start}${key}=${MASK}` : all)],
  // chave=valor em formulários e textos soltos
  [new RegExp(`(?<![\\w-])([\\w-]*(?:${NAMES})[\\w-]*)(["']?\\s*[=:]\\s*["']?)([^\\s"'&,;}<]+)`, 'gi'), `$1$2${MASK}`],
]

export function maskText(text: string): string {
  const known = PATTERNS.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement as string), maskFields(coverFields(text)))
  // Por último: o número pode ser parte de um e-mail ou de um token, que já saiu inteiro.
  const safe = coverCellphones(coverCards(known, MASK), MASK)
  // Em um parâmetro pode haver outro endereço ou um JSON codificado.
  return safe.replace(/(^|[?&])([^=&?#\s"'<>]+=)([^&#\s"'<>]+)/g, (all, start: string, key: string, value: string) => {
    if (key.includes('%') && isSecret(decodeURIComponentSafe(key.slice(0, -1)))) return start + key + MASK
    return /%[\da-f]{2}|\+/i.test(value) ? start + key + maskEncoded(value) : all
  })
}

/** Campos com nome de segredo em um JSON cortado ou embutido em outro texto. O valor sai inteiro, também quando é uma lista ou um objeto. */
function maskFields(text: string): string {
  const key = /"([^"\\\n]{1,80})"\s*:\s*/g
  let out = ''
  let from = 0
  for (let found = key.exec(text); found; found = key.exec(text)) {
    if (!SECRET_KEY.test(found[1]!)) continue
    const start = key.lastIndex
    const end = valueEnd(text, start)
    if (end === start || /^(null|"")$/.test(text.slice(start, end))) continue
    out += `${text.slice(from, start)}"${MASK}"`
    key.lastIndex = from = end
  }
  return out + text.slice(from)
}

let nested = 0
/** Mascara o que está codificado, e o que já não tem nada a esconder fica como veio. */
function maskEncoded(value: string): string {
  if (nested > 2) return value
  const inner = decodeURIComponentSafe(value.replaceAll('+', ' '))
  nested++
  try {
    const safe = maskText(inner)
    return safe === inner ? value : encodeURIComponent(safe).replaceAll(encodeURIComponent(MASK), MASK)
  } finally {
    nested--
  }
}

function maskValue(value: unknown, key = ''): unknown {
  if (isSecret(key) && value !== null && value !== '') return MASK
  // O nome do campo diz que o número é de um pedido, e não de um celular.
  if (ORDER.test(key) && /^\d{11}$/.test(String(value))) return maskText(`pedido ${value}`) === `pedido ${value}` ? value : MASK
  if (typeof value === 'string') return maskText(value)
  if (typeof value === 'number') return Math.abs(value) >= 1e10 && maskText(String(value)) !== String(value) ? MASK : value
  if (Array.isArray(value)) return value.map((item) => maskValue(item))
  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
    // Lista de campos, como [{"name": "matricula", "value": "..."}]
    const named = entries.some(([k, v]) => /^(?:name|key|id|field|label|nome|chave|campo)$/i.test(k) && typeof v === 'string' && isOwnField(v))
    return Object.fromEntries(entries.map(([k, v]) => [k, named && /^(?:value|val|content|valor|conteudo)$/i.test(k) && v !== null && v !== '' ? MASK : maskValue(v, k)]))
  }
  return value
}

export function maskHeaders(headers: Record<string, string>): Record<string, string> {
  return maskValue(headers) as Record<string, string>
}

export function maskBody(body: string | null): string | null {
  if (!body) return body
  try {
    // Um número maior que o JavaScript guarda perderia os últimos dígitos na leitura, e com eles a conferência do cartão.
    const whole = body.replace(/((?:^|[:[,])\s*)(\d{17,19})(?=\s*(?:[,}\]]|$))/g, (all, start: string, digits: string) => (isCard(digits) ? `${start}"${MASK}"` : all))
    return JSON.stringify(maskValue(JSON.parse(whole)), null, 2)
  } catch {
    // Não é JSON (ou foi cortado): formulários e textos passam pelos padrões.
    const form = body.replace(/(^|&)([^=&\s]+)=([^&]*)/g, (all, sep: string, key: string) =>
      isSecret(decodeURIComponentSafe(key)) ? `${sep}${key}=${MASK}` : all,
    )
    return maskText(form)
  }
}

function decodeURIComponentSafe(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    // Sistemas antigos codificam em ISO-8859-1.
    return text.replace(/%([\da-f]{2})/gi, (_all, code: string) => String.fromCharCode(parseInt(code, 16)))
  }
}

/** Requisição sem senhas, tokens e dados pessoais. */
export const maskRequest = (request: NetworkDetail): NetworkDetail => ({
  ...request,
  url: maskText(request.url),
  error: request.error && maskText(request.error),
  requestHeaders: maskHeaders(request.requestHeaders),
  requestBody: maskBody(request.requestBody),
  responseHeaders: maskHeaders(request.responseHeaders),
  responseBody: maskBody(request.responseBody),
})

/** Um elemento que tem o nome de um campo da pessoa mostra o valor dele como texto. */
function maskApp(app: AppEvidence): AppEvidence {
  const { element } = app
  if (!element || ![element.resourceId, element.description].some(isOwnField)) return cleanApp(app, maskText)
  const { text } = element
  return cleanApp(app, (value) => maskText(text && !isOwnField(text) ? value.replaceAll(text, MASK) : value))
}

export function maskEvidence(evidence: Evidence): Evidence {
  const { element, request, apis, app } = evidence
  return {
    ...evidence,
    pageUrl: maskText(evidence.pageUrl),
    pageTitle: maskText(evidence.pageTitle),
    consoleErrors: evidence.consoleErrors.map(maskText),
    ...(evidence.test && {
      test: {
        ...evidence.test,
        name: maskText(evidence.test.name),
        feature: maskText(evidence.test.feature),
        environment: maskText(evidence.test.environment),
        steps: evidence.test.steps.map(maskText),
        message: maskText(evidence.test.message),
        example: evidence.test.example && maskText(evidence.test.example),
      },
    }),
    element: element && { ...element, selector: maskText(element.selector), text: element.text && isOwnField(element.selector) && !isOwnField(element.text) ? MASK : maskText(element.text), html: maskText(element.html) },
    request: request && maskRequest(request),
    ...(apis && { apis: apis.map(maskRequest) }),
    ...(app && { app: maskApp(app) }),
  }
}

/** Relato inteiro sem os dados sensíveis, para um bug ou um item dele. */
export const maskItem = <T extends Pick<BugItem, 'title' | 'description' | 'origin' | 'evidence'>>(report: T): T => ({
  ...report,
  title: maskText(report.title),
  description: maskText(report.description),
  origin: report.origin && { ...report.origin, name: maskText(report.origin.name) },
  evidence: maskEvidence(report.evidence),
})
