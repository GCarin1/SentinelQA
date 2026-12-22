/** Markdown reduzido aos blocos que os relatos usam, para virar o formato de cada ferramenta. */
export type Block =
  | { kind: 'titulo'; level: number; text: string }
  | { kind: 'paragrafo'; text: string }
  | { kind: 'lista'; ordered: boolean; items: string[] }
  | { kind: 'codigo'; lang: string; text: string }

const FENCE = /^\s*(`{3,})\s*([\w-]*)\s*$/
const HEADING = /^(#{1,6})\s+(.+)$/
const ITEM = /^\s*(?:([-*+])|\d+[.)])\s+(.*)$/

export function parseMarkdown(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let paragraph: string[] = []
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: 'paragrafo', text: paragraph.join('\n') })
    paragraph = []
  }
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at]!
    const fence = FENCE.exec(line)
    const heading = HEADING.exec(line)
    const item = ITEM.exec(line)
    if (fence) {
      flush()
      const end = lines.findIndex((text, index) => index > at && text.trim() === fence[1])
      const stop = end === -1 ? lines.length : end
      blocks.push({ kind: 'codigo', lang: fence[2]!, text: lines.slice(at + 1, stop).join('\n') })
      at = stop
    } else if (heading) {
      flush()
      blocks.push({ kind: 'titulo', level: heading[1]!.length, text: heading[2]!.trim() })
    } else if (item) {
      flush()
      const ordered = item[1] === undefined
      const last = blocks.at(-1)
      const adjacent = at > 0 && ITEM.test(lines[at - 1]!)
      if (adjacent && last?.kind === 'lista' && last.ordered === ordered) last.items.push(item[2]!)
      else blocks.push({ kind: 'lista', ordered, items: [item[2]!] })
    } else if (line.trim()) paragraph.push(line.trim())
    else flush()
  }
  flush()
  return blocks
}

const CUT = '(cortado)'

/** Respeita o limite de tamanho das ferramentas: encurta blocos de código longos e, por fim, o que sobrar. */
export function fitBlocks(blocks: Block[], total: number, note: string, code = 3000): Block[] {
  let cut = false
  let left = total
  const out: Block[] = []
  for (const original of blocks) {
    let block = original
    if (block.kind === 'codigo' && block.text.length > code) {
      block = { ...block, text: `${block.text.slice(0, code)}\n${CUT}` }
      cut = true
    }
    const size = block.kind === 'lista' ? block.items.join('').length : block.text.length
    if (size > left) {
      cut = true
      if (block.kind === 'paragrafo') out.push({ ...block, text: `${block.text.slice(0, left)} ${CUT}` })
      break
    }
    left -= size
    out.push(block)
  }
  return cut ? [...out, { kind: 'paragrafo', text: note }] : out
}

interface Span {
  text: string
  mark: 'strong' | 'code' | null
}

function spans(text: string): Span[] {
  return text
    .split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/)
    .filter(Boolean)
    .map((part): Span => {
      if (/^\*\*.+\*\*$/.test(part)) return { text: part.slice(2, -2), mark: 'strong' }
      if (/^`.+`$/.test(part)) return { text: part.slice(1, -1), mark: 'code' }
      return { text: part, mark: null }
    })
}

type Node = Record<string, unknown>

function adfInline(text: string): Node[] {
  return spans(text).flatMap(({ text: content, mark }) =>
    content.split('\n').flatMap((line, index): Node[] => [
      ...(index ? [{ type: 'hardBreak' }] : []),
      ...(line ? [{ type: 'text', text: line, ...(mark ? { marks: [{ type: mark }] } : {}) }] : []),
    ]),
  )
}

/** Atlassian Document Format, o formato de texto do Jira. */
export function toAdf(blocks: Block[]): Node {
  const paragraph = (text: string): Node => ({ type: 'paragraph', content: adfInline(text) })
  const content = blocks.map((block): Node => {
    switch (block.kind) {
      case 'titulo':
        return { type: 'heading', attrs: { level: block.level }, content: adfInline(block.text) }
      case 'paragrafo':
        return paragraph(block.text)
      case 'lista':
        return {
          type: block.ordered ? 'orderedList' : 'bulletList',
          content: block.items.map((item) => ({ type: 'listItem', content: [paragraph(item)] })),
        }
      case 'codigo':
        return {
          type: 'codeBlock',
          ...(block.lang ? { attrs: { language: block.lang } } : {}),
          content: block.text ? [{ type: 'text', text: block.text }] : [],
        }
    }
  })
  return { type: 'doc', version: 1, content }
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function htmlInline(text: string): string {
  return spans(text)
    .map(({ text: content, mark }) => {
      const safe = escape(content).replace(/\n/g, '<br>')
      return mark ? `<${mark}>${safe}</${mark}>` : safe
    })
    .join('')
}

export function toHtml(blocks: Block[]): string {
  return blocks
    .map((block) => {
      switch (block.kind) {
        case 'titulo':
          return `<h${block.level}>${htmlInline(block.text)}</h${block.level}>`
        case 'paragrafo':
          return `<p>${htmlInline(block.text)}</p>`
        case 'lista': {
          const tag = block.ordered ? 'ol' : 'ul'
          return `<${tag}>${block.items.map((item) => `<li>${htmlInline(item)}</li>`).join('')}</${tag}>`
        }
        case 'codigo':
          return `<pre>${escape(block.text)}</pre>`
      }
    })
    .join('')
}
