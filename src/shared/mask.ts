import { cleanApp } from './app-bug'
import { isCnpj, isCpf } from './documents'
import type { Evidence, NetworkDetail } from './types'

export const MASK = '[mascarado]'

const SECRET_KEY =
  /^(proxy-)?authorization$|^(set-)?cookie$|api[-_]?key|private[-_]?key|token|secret|passw(or)?d|passphrase|passcode|(^|[-_])pwd|^(pass|otp|pin|jwt|sid|session)$|^x-(auth|session)|senha|credential|session[-_]?id|csrf|xsrf|^(cpf|cnpj|rg|cvv|cvc|e-?mail|telefone|celular|phone)$|card[-_]?number|numero[-_]?cartao/i

const NAMES = 'token|secret|senha|password|passwd|passphrase|pwd|api[-_]?key|private[-_]?key|session[-_]?id|cpf|cnpj'
const JSON_NAMES = `${NAMES}|authorization|cookie|e-?mail`

type Replacement = string | ((found: string, ...groups: string[]) => string)
const PATTERNS: [RegExp, Replacement][] = [
  // Campo de formulário, como o token escondido de uma página
  [
    /<(?:input|meta)\b(?:"[^"]*"|'[^']*'|[^>"'])*(?:>|["'][^"']*$|$)/gi,
    (tag) =>
      [...tag.matchAll(/\s(?:name|id|type|autocomplete)\s*=\s*["']?([^"'\s>]+)/gi)].some(([, name]) => SECRET_KEY.test(name!))
        ? tag.replace(/(\s(?:value|content)\s*=\s*)(?:"[^"]*"?|'[^']*'?|[^\s>]+)/gi, `$1"${MASK}"`)
        : tag,
  ],
  // Formulário com arquivos: o nome vem em uma linha e o valor depois de uma linha vazia
  [
    /(form-data;[^\r\n]*?\bname="([^"\r\n]*)"[^\r\n]*(?:\r?\n[^\r\n]+)*\r?\n\r?\n)([\s\S]*?)(?=\r?\n--|$)/gi,
    (all, head, name) => (SECRET_KEY.test(name!) ? head + MASK : all),
  ],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, `$1 ${MASK}`],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, MASK],
  [/\b(?:sk|pk|ghp|gho|ghs|xox[abp])[-_][A-Za-z0-9_-]{12,}/g, MASK],
  // O texto antes de cada nome é conferido para um conteúdo longo não ser relido a cada letra.
  [/(?<![\w.%+-])[\w.%+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/g, MASK],
  [/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, MASK],
  [/\b[\dA-Z]{2}\.[\dA-Z]{3}\.[\dA-Z]{3}\/[\dA-Z]{4}-\d{2}\b/g, MASK],
  [/\b(?:\d{4}[ -]){3}\d{4}\b/g, MASK],
  // CPF ou CNPJ sem pontuação: só quando os dígitos verificadores conferem, para não esconder outros números
  [/(?<!\d)(?:\d{14}|\d{11})(?!\d)/g, (digits) => (isCpf(digits) || isCnpj(digits) ? MASK : digits)],
  // "chave": "valor" em JSON cortado ou embutido em outro texto
  [new RegExp(`("[\\w-]*(?:${JSON_NAMES})[\\w-]*"\\s*:\\s*")(?:[^"\\\\]|\\\\.)*`, 'gi'), `$1${MASK}`],
  // O mesmo, em JSON guardado dentro de um texto de outro JSON
  [new RegExp(`(\\\\"[\\w-]*(?:${JSON_NAMES})[\\w-]*\\\\"\\s*:\\s*\\\\")[^"\\\\]*`, 'gi'), `$1${MASK}`],
  // <senha>valor</senha> em XML
  [new RegExp(`(<[\\w:.-]*(?:${JSON_NAMES})[\\w.-]*(?:\\s[^<>]*)?>)[^<]+(?=</)`, 'gi'), `$1${MASK}`],
  // Parâmetro de endereço
  [/([?&])([^=&?#\s"'<>]+)=([^&#\s"'<>]+)/g, (all, start, key) => (SECRET_KEY.test(decodeURIComponentSafe(key!)) || (key === 'code' && all.length > 22) ? `${start}${key}=${MASK}` : all)],
  // chave=valor em formulários e textos soltos
  [new RegExp(`(?<![\\w-])([\\w-]*(?:${NAMES})[\\w-]*)(["']?\\s*[=:]\\s*["']?)([^\\s"'&,;}<]+)`, 'gi'), `$1$2${MASK}`],
]

export function maskText(text: string): string {
  return PATTERNS.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement as string), maskFields(text))
}

/** Campos com nome de segredo em um JSON cortado ou embutido em outro texto. O valor sai inteiro, também quando é uma lista ou um objeto. */
function maskFields(text: string): string {
  const key = /"([\w $.-]{1,80})"\s*:\s*/g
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

/** Onde termina o valor JSON que começa em `at`. Em um texto cortado, no fim dele. */
function valueEnd(text: string, at: number): number {
  let depth = 0
  for (let index = at; index < text.length; index++) {
    const char = text[index]!
    if (char === '"') {
      for (index++; index < text.length && text[index] !== '"'; index++) if (text[index] === '\\') index++
      if (!depth) return Math.min(index + 1, text.length)
    } else if (char === '[' || char === '{') depth++
    else if (char === ']' || char === '}') {
      if (depth <= 1) return depth ? index + 1 : index
      depth--
    } else if (!depth && /[,\s]/.test(char)) return index
  }
  return text.length
}

function maskValue(value: unknown, key = ''): unknown {
  if (SECRET_KEY.test(key) && value !== null && value !== '') return MASK
  if (typeof value === 'string') return maskText(value)
  if (Array.isArray(value)) return value.map((item) => maskValue(item))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskValue(v, k)]))
  }
  return value
}

export function maskHeaders(headers: Record<string, string>): Record<string, string> {
  return maskValue(headers) as Record<string, string>
}

export function maskBody(body: string | null): string | null {
  if (!body) return body
  try {
    return JSON.stringify(maskValue(JSON.parse(body)), null, 2)
  } catch {
    // Não é JSON (ou foi cortado): formulários e textos passam pelos padrões.
    const form = body.replace(/(^|&)([^=&\s]+)=([^&]*)/g, (all, sep: string, key: string) =>
      SECRET_KEY.test(decodeURIComponentSafe(key)) ? `${sep}${key}=${MASK}` : all,
    )
    return maskText(form)
  }
}

function decodeURIComponentSafe(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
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
    element: element && { ...element, selector: maskText(element.selector), text: maskText(element.text), html: maskText(element.html) },
    request: request && maskRequest(request),
    ...(apis && { apis: apis.map(maskRequest) }),
    ...(app && { app: cleanApp(app, maskText) }),
  }
}
