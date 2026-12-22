import { maskEvidence, maskText } from './mask'
import { SEVERITY_LABEL, type Bug, type Evidence } from './types'

/** Cerca maior que qualquer sequência de crases do conteúdo, para o bloco não fechar antes da hora. */
function fence(content: string, lang = ''): string {
  const longest = Math.max(2, ...[...content.matchAll(/`+/g)].map((m) => m[0].length))
  const ticks = '`'.repeat(longest + 1)
  return `${ticks}${lang}\n${content}\n${ticks}`
}

function headers(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([key, value]) => `${key}: ${value}`)
    .join('\n')
}

function langOf(body: string): string {
  try {
    JSON.parse(body)
    return 'json'
  } catch {
    return ''
  }
}

export function evidenceToMarkdown(e: Evidence): string {
  const out: string[] = [
    '## Ambiente',
    '',
    `- Página: ${e.pageUrl}`,
    `- Viewport: ${e.viewport.width} x ${e.viewport.height}`,
    `- Navegador: ${e.userAgent}`,
    `- Capturado em: ${e.capturedAt}`,
  ]
  if (e.test) {
    const { name, feature, steps, message, environment, example } = e.test
    out.push(
      '',
      '## Teste que falhou',
      '',
      `- Cenário: ${name}`,
      `- Funcionalidade: ${feature}`,
      ...(environment ? [`- Ambiente: ${environment}`] : []),
      ...(example ? [`- Exemplo: ${example}`] : []),
      `- Falha: ${message}`,
      '',
      '### Passos até a falha',
      '',
      fence(steps.join('\n'), 'gherkin'),
    )
  }
  if (e.element) {
    const { box, selector, html, styles } = e.element
    out.push(
      '',
      '## Elemento',
      '',
      `- Seletor: \`${selector}\``,
      `- Dimensões: ${box.width} x ${box.height} px`,
      `- Posição na tela: x ${box.x}, y ${box.y}`,
      ...Object.entries(styles).map(([key, value]) => `- ${key}: ${value}`),
      '',
      fence(html, 'html'),
    )
  }
  if (e.request) {
    const r = e.request
    out.push(
      '',
      '## Requisição',
      '',
      `- Método: ${r.method}`,
      `- URL: ${r.url}`,
      `- Status: ${r.status === null ? 'sem resposta' : `${r.status} ${r.statusText}`.trim()}`,
      `- Duração: ${r.durationMs === null ? 'não medida' : `${r.durationMs} ms`}`,
    )
    if (r.error) out.push(`- Erro: ${r.error}`)
    out.push('', '### Cabeçalhos da requisição', '', fence(headers(r.requestHeaders)))
    if (r.requestBody) out.push('', '### Corpo da requisição', '', fence(r.requestBody, langOf(r.requestBody)))
    out.push('', '### Cabeçalhos da resposta', '', fence(headers(r.responseHeaders)))
    if (r.responseBody) out.push('', '### Resposta', '', fence(r.responseBody, langOf(r.responseBody)))
  }
  if (e.consoleErrors.length) {
    out.push('', '## Erros no console', '', fence(e.consoleErrors.join('\n')))
  }
  return out.join('\n')
}

/** Título e corpo do relato, sem as imagens, que cada destino recebe do seu jeito. */
export function bugReport(bug: Bug, mask: boolean): { title: string; body: string } {
  const text = mask ? maskText : (value: string) => value
  const evidence = mask ? maskEvidence(bug.evidence) : bug.evidence
  return {
    title: text(bug.title).replace(/\s+/g, ' ').trim(),
    body: [
      `- Bug: ${bug.id}`,
      `- Severidade: ${SEVERITY_LABEL[bug.severity]}`,
      `- Criado em: ${bug.createdAt}`,
      '',
      '## Descrição',
      '',
      text(bug.description) || 'Sem descrição.',
      '',
      evidenceToMarkdown(evidence),
    ].join('\n'),
  }
}

export function bugToMarkdown(bug: Bug, mask: boolean, imagePath = (name: string) => name): string {
  const { title, body } = bugReport(bug, mask)
  const images = bug.images.map((image) => `![${image.label}](${imagePath(image.name)})`)
  return [`# ${title}`, '', body, ...(images.length ? ['', '## Capturas de tela', '', images.join('\n\n')] : []), ''].join('\n')
}
