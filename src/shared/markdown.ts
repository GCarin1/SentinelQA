import { NETWORK_LABEL } from './condition'
import { allImages } from './bug-merge'
import { maskEvidence, maskItem, maskText } from './mask'
import { BUG_STATUS_LABEL, SEVERITY_LABEL, type Bug, type BugItem, type Evidence, type NetworkDetail } from './types'

/** Cerca maior que qualquer sequência de crases do conteúdo, para o bloco não fechar antes da hora. */
function fence(content: string, lang = ''): string {
  const longest = Math.max(2, ...[...content.matchAll(/`+/g)].map((m) => m[0].length))
  const ticks = '`'.repeat(longest + 1)
  return `${ticks}${lang}\n${content}\n${ticks}`
}

/** Percorre as linhas sabendo quais estão dentro de um bloco de código. Devolve também a cerca que ficou aberta. */
function outsideFences(text: string, edit: (line: string) => string): { text: string; open: string } {
  let open = ''
  const lines = text.split('\n').map((line) => {
    const mark = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (!mark) return open ? line : edit(line)
    if (!open) open = mark[1]![0] === '`' && mark[2]!.includes('`') ? '' : mark[1]!
    else if (mark[1]!.startsWith(open) && !mark[2]!.trim()) open = ''
    return line
  })
  return { text: lines.join('\n'), open }
}

/** Fecha o bloco de código que a pessoa deixou aberto, para ele não engolir as seções seguintes. */
function closeFence(text: string): string {
  const { open } = outsideFences(text, (line) => line)
  return open ? `${text}\n${open}` : text
}

/** Desce os títulos um nível, para um texto caber dentro de uma seção. */
const deepen = (text: string): string => outsideFences(text, (line) => line.replace(/^(#{1,5})(?=\s)/, '#$1')).text

/** Código dentro de uma linha, com cerca maior que as crases do conteúdo. */
function code(content: string): string {
  const ticks = '`'.repeat(Math.max(0, ...[...content.matchAll(/`+/g)].map((m) => m[0].length)) + 1)
  return ticks.length > 1 ? `${ticks} ${content} ${ticks}` : `${ticks}${content}${ticks}`
}

/** Um valor de lista ocupa uma linha só: uma quebra criaria títulos falsos. */
const line = (text: string) => text.replace(/\s+/g, ' ').trim()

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
  const { app } = e
  const out: string[] = [
    '## Ambiente',
    '',
    ...(app
      ? [
          `- Aplicativo: ${line(`${app.package} ${app.version}`)}`,
          ...(app.activity ? [`- Tela: ${line(app.activity)}`] : []),
          `- Aparelho: ${line(app.device)}`,
          ...(e.viewport.width ? [`- Tamanho da tela: ${e.viewport.width} x ${e.viewport.height}`] : []),
        ]
      : [`- Página: ${line(e.pageUrl)}`, `- Viewport: ${e.viewport.width} x ${e.viewport.height}`, `- Navegador: ${e.userAgent}`]),
    ...(e.network ? [`- Rede: ${NETWORK_LABEL[e.network]}`] : []),
    `- Capturado em: ${e.capturedAt}`,
    ...(app?.notice ? [`- Captura: ${line(app.notice)}`] : []),
  ]
  if (e.test) {
    const { name, feature, steps, message, environment, example } = e.test
    out.push(
      '',
      '## Teste que falhou',
      '',
      `- Cenário: ${line(name)}`,
      `- Funcionalidade: ${line(feature)}`,
      ...(environment ? [`- Ambiente: ${line(environment)}`] : []),
      ...(example ? [`- Exemplo: ${line(example)}`] : []),
      `- Falha: ${line(message)}`,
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
      `- Seletor: ${code(line(selector))}`,
      `- Dimensões: ${box.width} x ${box.height} px`,
      `- Posição na tela: x ${box.x}, y ${box.y}`,
      ...Object.entries(styles).map(([key, value]) => `- ${key}: ${value}`),
      ...(html ? ['', fence(html, 'html')] : []),
    )
  }
  if (app?.steps.length) out.push('', '## Passos até o defeito', '', fence(app.steps.join('\n'), 'gherkin'))
  if (app?.element) {
    const { kind, label, className, resourceId, description, text, locator, xpath, box } = app.element
    out.push(
      '',
      '## Elemento',
      '',
      `- Elemento: ${line(`${label ? `${label}, ` : ''}${kind}`)}`,
      `- Localizador: ${code(line(locator))}`,
      ...(resourceId ? [`- Identificador: ${code(line(resourceId))}`] : []),
      ...(description ? [`- Descrição: ${line(description)}`] : []),
      ...(text ? [`- Texto: ${line(text)}`] : []),
      `- Classe: ${line(className)}`,
      `- XPath: ${code(line(xpath))}`,
      `- Dimensões: ${box.width} x ${box.height} px`,
      `- Posição na tela: x ${box.x}, y ${box.y}`,
    )
  }
  if (app?.crash) out.push('', '## Registro do fechamento', '', fence(app.crash))
  const call = (r: NetworkDetail, level: string) => {
    out.push(
      '',
      `- Método: ${r.method}`,
      `- URL: ${r.url}`,
      `- Status: ${r.status === null ? 'sem resposta' : `${r.status} ${r.statusText}`.trim()}`,
      `- Duração: ${r.durationMs === null ? 'não medida' : `${r.durationMs} ms`}`,
    )
    if (r.error) out.push(`- Erro: ${line(r.error)}`)
    out.push('', `${level} Cabeçalhos da requisição`, '', fence(headers(r.requestHeaders)))
    if (r.requestBody) out.push('', `${level} Corpo da requisição${r.requestCut ? ' (só o começo)' : ''}`, '', fence(r.requestBody, langOf(r.requestBody)))
    out.push('', `${level} Cabeçalhos da resposta`, '', fence(headers(r.responseHeaders)))
    if (r.responseBody) out.push('', `${level} Resposta${r.responseCut ? ' (só o começo)' : ''}`, '', fence(r.responseBody, langOf(r.responseBody)))
  }
  if (e.request) {
    out.push('', '## Requisição')
    call(e.request, '###')
  }
  if (e.consoleErrors.length) {
    out.push('', '## Erros no console', '', fence(e.consoleErrors.join('\n')))
  }
  // Por último: no pedido à IA, um corte por tamanho não pode tirar o resto da evidência.
  if (e.apis?.length) {
    out.push('', e.app ? '## Chamadas de API do aplicativo' : '## APIs acionadas pelo elemento')
    for (const api of e.apis) {
      out.push('', `### ${api.method} ${code(line(api.url))}`)
      call(api, '####')
    }
  }
  return out.join('\n')
}

const itemText = (item: BugItem, index: number): string =>
  [`## Item ${index + 2}: ${line(item.title)}`, '', `- Severidade: ${SEVERITY_LABEL[item.severity]}`, '', closeFence(item.description) || 'Sem descrição.'].join('\n')
const itemEvidence = ({ evidence }: Pick<BugItem, 'evidence'>, index: number): string => [`## Dados técnicos do item ${index + 2}`, '', deepen(evidenceToMarkdown(evidence))].join('\n')

/** Um item inteiro, para o pedido à IA. */
export const itemToMarkdown = (item: BugItem, index: number): string => `${itemText(item, index)}\n\n${itemEvidence(item, index)}`

/** Título e corpo do relato, sem as imagens, que cada destino recebe do seu jeito. */
export function bugReport(bug: Bug, mask: boolean): { title: string; body: string } {
  const text = mask ? maskText : (value: string) => value
  const evidence = mask ? maskEvidence(bug.evidence) : bug.evidence
  const items = mask ? bug.items.map(maskItem) : bug.items
  return {
    title: text(bug.title).replace(/\s+/g, ' ').trim(),
    body: [
      `- Bug: ${bug.id}`,
      `- Severidade: ${SEVERITY_LABEL[bug.severity]}`,
      `- Criado em: ${bug.createdAt}`,
      ...(items.length ? [`- Itens: ${items.length + 1}`] : []),
      '',
      '## Descrição',
      '',
      closeFence(text(bug.description)) || 'Sem descrição.',
      '',
      // Os textos vêm antes dos dados técnicos: um corte por tamanho não pode sumir com um item.
      ...items.flatMap((item, index) => [itemText(item, index), '']),
      evidenceToMarkdown(evidence),
      ...items.flatMap((item, index) => ['', itemEvidence(item, index)]),
    ].join('\n'),
  }
}

export function bugToMarkdown(bug: Bug, mask: boolean, imagePath = (name: string) => name): string {
  const { title, body } = bugReport(bug, mask)
  const images = allImages(bug).map((image) => `![${image.label}](${imagePath(image.name)})`)
  // O status só vale aqui: um item já criado no Jira ou no Businessmap não acompanha as mudanças.
  return [`# ${title}`, '', `- Status: ${BUG_STATUS_LABEL[bug.status]}`, body, ...(images.length ? ['', '## Capturas de tela', '', images.join('\n\n')] : []), ''].join('\n')
}
