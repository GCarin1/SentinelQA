import type { Bug, Evidence } from '../src/shared/types'

export const evidence: Evidence = {
  pageUrl: 'https://app.test/pagar?token=abc123&aba=2',
  pageTitle: 'Pagar',
  viewport: { width: 390, height: 844 },
  userAgent: 'Teste/1.0',
  capturedAt: '2026-12-22T10:00:00.000Z',
  element: null,
  consoleErrors: ['falha para ana@empresa.com'],
  request: {
    id: 1,
    method: 'POST',
    url: 'https://app.test/api/pagar?api_key=xyz987',
    type: 'Fetch',
    status: 500,
    statusText: 'Internal Server Error',
    error: null,
    startedAt: '2026-12-22T10:00:00.000Z',
    durationMs: 42,
    requestHeaders: { Authorization: 'Bearer segredo-do-usuario', Accept: 'application/json' },
    requestBody: '{"cliente":{"email":"ana@empresa.com","senha":"s3nh4!"},"valor":10}',
    responseHeaders: { 'Set-Cookie': 'sid=cookie-secreto', 'Content-Type': 'application/json' },
    responseBody: '{"erro":"cpf 123.456.789-09 inválido"}',
  },
}

export const SECRETS = [
  'abc123', 'xyz987', 'segredo-do-usuario', 'ana@empresa.com', 's3nh4!', 'cookie-secreto', '123.456.789-09',
]

export const bug: Bug = {
  id: 7,
  title: 'Pagamento falha',
  description: 'Erro para ana@empresa.com',
  severity: 'alta',
  evidence,
  images: [{ name: 'pagina.png', label: 'Página' }],
  links: [],
  createdAt: '2026-12-22T10:00:00.000Z',
}
