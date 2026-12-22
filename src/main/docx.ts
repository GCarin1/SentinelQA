import { strFromU8, unzipSync } from 'fflate'

const MAX_XML = 50 * 1024 * 1024
const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const decode = (text: string) =>
  text.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w+));/gi, (whole, hex: string, dec: string, name: string) => {
    if (name) return ENTITY[name] ?? whole
    const code = hex ? parseInt(hex, 16) : Number(dec)
    return code <= 0x10ffff ? String.fromCodePoint(code) : ''
  })

const attribute = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]

/** O que cada estilo do documento põe antes do parágrafo: título ou item de lista. O identificador muda com o idioma do Word; o nome interno, não. */
function prefixes(styles: string): Map<string, string> {
  const found = new Map<string, string>()
  for (const [style] of styles.matchAll(/<w:style\b[\s\S]*?<\/w:style>/g)) {
    const id = attribute(style, 'w:styleId')
    const name = /<w:name\b[^>]*\bw:val="([^"]*)"/.exec(style)?.[1]?.toLowerCase()
    const level = name === 'title' ? 1 : Number(/^heading ([1-6])$/.exec(name ?? '')?.[1])
    if (id && level) found.set(id, `${'#'.repeat(level)} `)
    else if (id && style.includes('<w:numPr>')) found.set(id, '- ')
  }
  return found
}

/** Texto de um arquivo .docx em Markdown simples: títulos, listas e tabelas. Imagens e comentários ficam de fora. */
export function docxToText(file: Uint8Array): string {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(file, {
      filter: ({ name, originalSize }) => {
        if (name !== 'word/document.xml' && name !== 'word/styles.xml') return false
        if (originalSize > MAX_XML) throw new Error('grande')
        return true
      },
    })
  } catch {
    throw new Error('não é um documento do Word válido, é grande demais ou tem senha.')
  }
  const main = files['word/document.xml']
  if (!main) throw new Error('não é um documento do Word válido.')
  const styles = prefixes(files['word/styles.xml'] ? strFromU8(files['word/styles.xml']) : '')
  // O Word repete caixas de texto em um formato antigo, para versões anteriores.
  const xml = strFromU8(main).replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/g, '')

  const blocks: { text: string; kind: 'texto' | 'lista' | 'tabela' }[] = []
  /** Tabelas abertas, da mais externa para a mais interna, cada uma com as linhas já lidas. */
  const tables: { rows: string[][]; cell: string[] }[] = []
  let text = ''
  let prefix = ''
  let inText = false
  const endParagraph = () => {
    const line = text.trim()
    const table = tables.at(-1)
    if (line && table) table.cell.push(line.replace(/\s*\n\s*/g, ' '))
    else if (line) blocks.push({ text: prefix + line, kind: prefix.endsWith('- ') ? 'lista' : 'texto' })
    text = ''
    prefix = ''
  }
  for (const [, tag, content] of xml.matchAll(/<([^>]+)>|([^<]+)/g)) {
    if (content !== undefined) {
      if (inText) text += decode(content)
      continue
    }
    const name = /^\/?[\w:]+/.exec(tag!)?.[0]
    const empty = tag!.endsWith('/')
    switch (name) {
      case 'w:t':
        inText = !empty
        break
      case '/w:t':
        inText = false
        break
      case 'w:tab':
        text += '\t'
        break
      case 'w:br':
      case 'w:cr':
        text += '\n'
        break
      case 'w:pStyle':
        prefix = styles.get(attribute(tag!, 'w:val') ?? '') ?? ''
        break
      case 'w:ilvl':
        if (!prefix.startsWith('#')) prefix = `${'  '.repeat(Number(attribute(tag!, 'w:val')) || 0)}- `
        break
      case '/w:p':
        endParagraph()
        break
      case 'w:tbl':
        endParagraph()
        tables.push({ rows: [], cell: [] })
        break
      case 'w:tr':
        if (!empty) tables.at(-1)?.rows.push([])
        break
      case '/w:tc': {
        const table = tables.at(-1)
        table?.rows.at(-1)?.push(table.cell.join(' ').replace(/\|/g, '\\|'))
        if (table) table.cell = []
        break
      }
      case '/w:tbl': {
        const { rows } = tables.pop() ?? { rows: [] }
        const lines = rows.map((row) => `| ${row.join(' | ')} |`)
        const outer = tables.at(-1)
        if (outer) outer.cell.push(rows.flat().filter(Boolean).join(' '))
        else if (lines.length) blocks.push({ text: [lines[0], `|${' --- |'.repeat(rows[0]!.length)}`, ...lines.slice(1)].join('\n'), kind: 'tabela' })
      }
    }
  }
  endParagraph()
  const result = blocks.reduce((all, { text, kind }, index) => {
    const together = kind === 'lista' && blocks[index - 1]?.kind === 'lista'
    return all + (index === 0 ? '' : together ? '\n' : '\n\n') + text
  }, '')
  if (!result) throw new Error('não tem texto. Documentos feitos só de imagens não podem ser lidos.')
  return result
}
