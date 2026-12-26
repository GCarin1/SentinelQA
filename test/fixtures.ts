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
  status: 'aberto',
  origin: null,
  items: [],
  unseen: false,
  evidence,
  images: [{ name: 'pagina.png', label: 'Página' }],
  links: [],
  createdAt: '2026-12-22T10:00:00.000Z',
}

/** PDF de uma página por texto. Um texto vazio dá uma página em branco. */
export function pdf(...pages: string[]): Uint8Array {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${4 + index * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    ...pages.flatMap((text, index) => {
      const content = text.split('\n').map((line, row) => `BT /F1 12 Tf 50 ${700 - row * 20} Td (${line}) Tj ET`).join('\n')
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`,
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      ]
    }),
  ]
  let body = '%PDF-1.4\n'
  const offsets = objects.map((object, index) => {
    const at = body.length
    body += `${index + 1} 0 obj\n${object}\nendobj\n`
    return at
  })
  const xref = body.length
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}`
  return Buffer.from(`${body}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`, 'latin1')
}
