import type { Evidence } from './types'

export const MASK = '[mascarado]'

const SECRET_KEY =
  /^(proxy-)?authorization$|^(set-)?cookie$|api[-_]?key|token|secret|passw(or)?d|senha|credential|session[-_]?id|^(cpf|cnpj|rg|cvv|cvc|e-?mail|telefone|celular|phone)$|card[-_]?number|numero[-_]?cartao/i

const PATTERNS: [RegExp, string][] = [
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, `$1 ${MASK}`],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, MASK],
  [/\b(?:sk|pk|ghp|gho|ghs|xox[abp])[-_][A-Za-z0-9_-]{12,}/g, MASK],
  [/[\w.%+-]+@[\w-]+(?:\.[\w-]+)+/g, MASK],
  [/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, MASK],
  [/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, MASK],
  [/\b(?:\d{4}[ -]){3}\d{4}\b/g, MASK],
  // "chave": "valor" em JSON cortado ou embutido em outro texto
  [
    /("[\w-]*(?:token|secret|senha|password|passwd|api[-_]?key|session[-_]?id|authorization|cookie|cpf|cnpj|e-?mail)[\w-]*"\s*:\s*")(?:[^"\\]|\\.)*/gi,
    `$1${MASK}`,
  ],
  // chave=valor em URLs, formulários e textos soltos
  [
    /\b([\w-]*(?:token|secret|senha|password|passwd|api[-_]?key|session[-_]?id|cpf|cnpj)[\w-]*)(["']?\s*[=:]\s*["']?)([^\s"'&,;}<]+)/gi,
    `$1$2${MASK}`,
  ],
]

export function maskText(text: string): string {
  return PATTERNS.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text)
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

export function maskEvidence(evidence: Evidence): Evidence {
  const { element, request } = evidence
  return {
    ...evidence,
    pageUrl: maskText(evidence.pageUrl),
    pageTitle: maskText(evidence.pageTitle),
    consoleErrors: evidence.consoleErrors.map(maskText),
    ...(evidence.test && {
      test: {
        ...evidence.test,
        name: maskText(evidence.test.name),
        steps: evidence.test.steps.map(maskText),
        message: maskText(evidence.test.message),
        example: evidence.test.example && maskText(evidence.test.example),
      },
    }),
    element: element && { ...element, text: maskText(element.text), html: maskText(element.html) },
    request: request && {
      ...request,
      url: maskText(request.url),
      requestHeaders: maskHeaders(request.requestHeaders),
      requestBody: maskBody(request.requestBody),
      responseHeaders: maskHeaders(request.responseHeaders),
      responseBody: maskBody(request.responseBody),
    },
  }
}
