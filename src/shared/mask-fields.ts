/** Nomes de campo que a pessoa escolheu mascarar, além dos que o SentinelQA já conhece. */

export const MASK = '[mascarado]'
export const MAX_MASK_FIELDS = 50
const MAX_NAME = 60
const MIN_LETTERS = 3

/** Traços, espaços, pontos e marcas invisíveis não fazem diferença em um nome. */
const JOINT = /[\s_.+\-\u00ad\u0300-\u036f\u200b-\u200d\u2010-\u2015]/
const known = new Map<string, string>()
/** Um caractere sem acento e em minúscula. Vazio some do nome, e a quebra separa um nome do outro. */
function plain(char: string): string {
  const code = char.charCodeAt(0)
  if ((code > 96 && code < 123) || (code > 47 && code < 58)) return char
  if (code > 64 && code < 91) return String.fromCharCode(code + 32)
  let found = known.get(char)
  if (found === undefined) {
    const base = char.normalize('NFKD')[0]!.toLowerCase()[0]!
    found = char !== '\n' && char !== '\r' && JOINT.test(char) ? '' : /[\p{L}\p{N}]/u.test(base) ? base : '\n'
    known.set(char, found)
  }
  return found
}

/** O texto só com letras e números, e de onde veio cada um. Entende também `\u00ed`, de um JSON. */
function fold(text: string): { folded: string; at: Int32Array } {
  const at = new Int32Array(text.length)
  let folded = ''
  for (let index = 0; index < text.length; index++) {
    const escaped = text[index] === '\\' && text[index + 1] === 'u' && /^[\da-f]{4}$/i.test(text.slice(index + 2, index + 6))
    const char = plain(escaped ? String.fromCharCode(parseInt(text.slice(index + 2, index + 6), 16)) : text[index]!)
    if (char) {
      at[folded.length] = index
      folded += char
    }
    if (escaped) index += 5
  }
  return { folded, at }
}

const simple = (name: string): string => fold(name).folded.replaceAll('\n', '')

/** Confere os nomes antes de salvar. Os repetidos saem em silêncio. */
export function checkMaskFields(value: unknown): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) throw new Error('Os campos para mascarar são inválidos.')
  const found = new Map<string, string>()
  for (const item of value as string[]) {
    const name = item.trim()
    if (!name) continue
    const bare = /^["'{\s]*([^"':={}]*[^"':={}\s])["'\s]*[:={}]/.exec(name)?.[1]
    if (/[:={}<>"\r\n]/.test(name)) throw new Error(`Escreva só o nome do campo, sem o valor${bare ? `: ${bare.slice(0, MAX_NAME)}` : ''}.`)
    if (name.length > MAX_NAME) throw new Error(`${name.slice(0, 20)}... é longo demais. Use até ${MAX_NAME} caracteres.`)
    const key = simple(name)
    if (key.length < MIN_LETTERS) throw new Error(`${name} é curto demais. Use pelo menos ${MIN_LETTERS} letras.`)
    if (!found.has(key)) found.set(key, name)
  }
  if (found.size > MAX_MASK_FIELDS) throw new Error(`São no máximo ${MAX_MASK_FIELDS} campos.`)
  return [...found.values()]
}

/** Os campos deste computador ficam todos, e entram os do arquivo que servem e ainda faltam. */
export function joinMaskFields(mine: string[], incoming: unknown): string[] {
  const all = [...mine]
  for (const item of Array.isArray(incoming) ? incoming : []) {
    try {
      const next = checkMaskFields([...all, item])
      if (next.length > all.length) all.push(next.at(-1)!)
    } catch {
      continue
    }
  }
  return all
}

/** Os campos do arquivo que não couberam na lista. */
export function leftMaskFields(list: string[], incoming: string[]): number {
  const kept = new Set(list.map(simple))
  return new Set(incoming.map(simple).filter((name) => name.length >= MIN_LETTERS && !kept.has(name))).size
}

let names: RegExp | null = null
let source: string[] = []

/** Passa a mascarar estes campos neste processo. Cada processo tem a sua lista. */
export function setMaskFields(list: string[]): void {
  source = list
  // O nome entra como texto: `simple` só deixa letras e números, e nada dele vale como expressão.
  const found = [...new Set(list.map(simple))].filter((name) => name.length >= MIN_LETTERS).sort((a, b) => b.length - a.length)
  names = found.length ? new RegExp(found.join('|'), 'g') : null
}

/** Roda com outra lista, para mostrar o efeito antes de salvar. */
export function withMaskFields<T>(list: string[], work: () => T): T {
  const before = source
  setMaskFields(list)
  try {
    return work()
  } finally {
    setMaskFields(before)
  }
}

const SHORT_NAME = 4
/** Onde cada nome da lista aparece. O nome não vale montado com o fim de uma palavra e o começo de outra, nem um nome curto no meio de uma. */
function* found(text: string): Generator<{ start: number; end: number }> {
  if (!names) return
  const { folded, at: places } = fold(text)
  const size = (index: number) => (text[places[index]!] === '\\' ? 6 : 1)
  const starts = (index: number) => {
    if (!index || places[index - 1]! + size(index - 1) < places[index]! || folded[index - 1] === '\n') return true
    const [before, now] = [text[places[index - 1]!]!, text[places[index]!]!]
    return /\d/.test(before) !== /\d/.test(now) || (/\p{Ll}/u.test(before) && /\p{Lu}/u.test(now))
  }
  names.lastIndex = 0
  for (let hit = names.exec(folded); hit; hit = names.exec(folded)) {
    const { 0: name, index } = hit
    const start = places[index]!
    const end = places[index + name.length - 1]! + size(index + name.length - 1)
    const ends = index + name.length >= folded.length || starts(index + name.length)
    if (starts(index) || (!/\s/.test(text.slice(start, end)) && (name.length > SHORT_NAME || ends))) yield { start, end }
    else names.lastIndex = index + 1
  }
}

/** O nome de um campo, de um parâmetro ou de um cabeçalho está na lista da pessoa. */
export const isOwnField = (key: string): boolean => !found(key).next().done

interface Span {
  from: number
  to: number
  /** O que entra no lugar, quando não é só a marca. */
  text?: string
}

const at = (pattern: RegExp, text: string, index: number): RegExpExecArray | null => {
  pattern.lastIndex = index
  return pattern.exec(text)
}

// Todas as expressões têm limite de tamanho: um texto grande é lido uma vez só.
const REST_OF_TAG = /[\p{L}\p{N}_.:-]{0,80}(?:\s[^<>]{0,2000})?>/uy
const REST_OF_ATTRIBUTE = /[^"'<>]{0,80}["']?[^<>]{0,1000}>/y
const VALUE_ATTRIBUTE = /[^"'<>]{0,80}["'][^<>]{0,500}?\s(?:value|valor|content)\s*=\s*(?=["'])/y
const PAIR = /[^"\\\n]{0,60}(\\*)"\s{0,20},\s{0,20}\1"(?:value|valor|val|content|conteudo)\1"\s{0,20}:\s{0,20}/iy
const ELEMENT = /[^"\n]{0,80}", valor: (.*?)(?=, opções: |, desabilitado|$)/my
const FILLED = /(?:[^"\n]{0,80}" com |[\w.[\]-]{0,60} é )(?=")/y
const SEPARATOR = /[\p{L}\p{N}\p{M}_$[\].%+-]{0,60}(?: ?\([^()\n]{0,30}\))?(?:[ \t\u00a0]{1,3}[\p{L}\p{M}º°._-]{1,30}){0,2}[ \t\u00a0]{0,20}(?:(\\*)(["']))?\s{0,20}(?::(?!\/\/)|={1,3}>?)[ \t\u00a0]{0,40}(\r?\n[ \t\u00a0]{0,40})?/uy
const TAGS = /\s{0,40}(?:<[^<>]{1,500}>\s{0,40}){1,8}/y
const LABEL_THEN_TAGS = /[^<>\n]{0,40}(?:<[^<>]{1,500}>\s{0,40}){1,8}/y
const SAME_LINE = /s?(?:[ \t]{1,3}(?:n[º°o.]{1,2}|é|foi|era|is))?["']?[ \t\u00a0|;/(#_.-]{1,10}["']?([^\s,;&"'<>{}|/()]{4,60})/iy
const NEXT_LINE = /[^\n\t\d]{0,30}\n\s{0,40}([^\r\n]{3,80})(?=\r?\n|$)/y
const TOKEN = /([ \t\u00a0]{0,20}(?:[,;&|][ \t\u00a0]{0,20})?)((?:[^\s,;&"<>{}|\\]|\\(?!["n\\])|,(?=\d))+)/y
const KEY_AHEAD = /[ \t\u00a0]*[\p{L}_][\p{L}\p{N}_.-]{0,40}[ \t]{0,3}[:=]/uy

const digitsIn = (text: string): number => text.replace(/\D/g, '').length

/** Troca o valor dos campos da pessoa em qualquer texto: JSON inteiro ou cortado, XML, HTML, endereço, passo de teste ou frase. */
export function coverFields(text: string): string {
  if (!names || !text) return text
  let out = ''
  let from = 0
  // A lista vem pronta: cobrir um valor usa a mesma expressão de busca.
  for (const { start, end } of [...found(text)]) {
    if (start < from) continue
    const value = valueOf(text, start, end)
    if (!value || value.to <= value.from) continue
    out += text.slice(from, value.from) + (value.text ?? MASK)
    from = value.to
  }
  out += text.slice(from)
  out = coverPairs(coverTables(out))
  // Nos passos, o valor pode vir antes do nome do campo.
  return out.replace(/"([^"\n]{1,500})"( em "([^"\n]{1,200})")/g, (all, _value, rest: string, label: string) => (isOwnField(label) ? `"${MASK}"${rest}` : all))
}

/** Tabela com o nome só no cabeçalho, como a dos exemplos de um teste. */
function coverTables(text: string): string {
  if (!/^[ \t]*\|/m.test(text)) return text
  let own: boolean[] | null = null
  return text
    .split('\n')
    .map((line) => {
      if (!/^[ \t]*\|/.test(line)) {
        own = null
        return line
      }
      const cells = line.split(/(?<!\\)\|/)
      if (!own) {
        own = cells.map((cell) => isOwnField(cell))
        return line
      }
      return cells.map((cell, index) => (own![index] && /[^\s:-]/.test(cell) ? ` ${MASK} ` : cell)).join('|')
    })
    .join('\n')
}

const PAIR_NAME = '(?:name|key|id|field|label|nome|chave|campo)'
const PAIR_VALUE = '(?:value|valor|val|content|conteudo)'
const VALUE_THEN_NAME = new RegExp(`((\\\\*)"${PAIR_VALUE}\\2"\\s{0,20}:\\s{0,20})(?:\\2"[^"\\\\\\n]{1,500}\\2"|[\\w.+-]{1,100})(\\s{0,20},\\s{0,20}\\2"${PAIR_NAME}\\2"\\s{0,20}:\\s{0,20}\\2"([^"\\\\\\n]{1,120})\\2")`, 'gi')
const FORM_NAME_FIRST = new RegExp(`(\\b${PAIR_NAME}=([^&=\\s]{1,120})&${PAIR_VALUE}=)[^&\\s"']{1,2000}`, 'gi')
const FORM_VALUE_FIRST = new RegExp(`(\\b${PAIR_VALUE}=)[^&\\s"']{1,2000}(&${PAIR_NAME}=([^&=\\s"']{1,120}))`, 'gi')
/** O nome em um campo e o valor em outro, nas ordens que `valueOf` não alcança. */
function coverPairs(text: string): string {
  const own = (name: string) => {
    try {
      return isOwnField(decodeURIComponent(name.replaceAll('+', ' ')))
    } catch {
      return isOwnField(name)
    }
  }
  return text
    .replace(VALUE_THEN_NAME, (all, start: string, bars: string, rest: string, name: string) => (isOwnField(name) ? `${start}${bars}"${MASK}${bars}"${rest}` : all))
    .replace(FORM_NAME_FIRST, (all, start: string, name: string) => (own(name) ? start + MASK : all))
    .replace(FORM_VALUE_FIRST, (all, start: string, rest: string, name: string) => (own(name) ? start + MASK + rest : all))
}

function valueOf(text: string, start: number, end: number): Span | null {
  const before = text.slice(Math.max(0, start - 80), start)
  const tag = /<([\p{L}\p{N}_:.-]*)$/u.exec(before)
  const open = tag && at(REST_OF_TAG, text, end)
  if (open) return open[0].endsWith('/>') ? null : inTag(text, REST_OF_TAG.lastIndex, tag[1]! + text.slice(start, end) + /^[^\s/>]*/.exec(open[0])![0])
  if (/\s(?:id|name|key|nome)\s*=\s*["']?[^"'<>=]*$/i.test(before) && text.lastIndexOf('<', start) > text.lastIndexOf('>', start)) {
    if (at(VALUE_ATTRIBUTE, text, end)) return quoted(text, VALUE_ATTRIBUTE.lastIndex)
    if (at(REST_OF_ATTRIBUTE, text, end)) return node(text, REST_OF_ATTRIBUTE.lastIndex)
    return null
  }
  const element = at(ELEMENT, text, end)
  if (element) return element[1] ? { from: ELEMENT.lastIndex - element[1].length, to: ELEMENT.lastIndex } : null
  if (at(FILLED, text, end)) return quoted(text, FILLED.lastIndex)
  const pair = at(PAIR, text, end)
  if (pair) return valueAt(text, PAIR.lastIndex, pair[1]!, true, false)
  const separator = at(SEPARATOR, text, end)
  if (separator) {
    const value = SEPARATOR.lastIndex
    // Um campo vazio no fim da linha não pode levar o campo de baixo.
    if (separator[3] && at(KEY_AHEAD, text, value)) return null
    return valueAt(text, value, separator[1] ?? '', separator[2] === '"', /[?&][^\s?&]*$/.test(before))
  }
  if (/>\s*[^<>]{0,40}$/.test(before) && at(LABEL_THEN_TAGS, text, end)) {
    const found = node(text, LABEL_THEN_TAGS.lastIndex)
    return found && digitsIn(text.slice(found.from, found.to)) > 2 ? found : null
  }
  if (/[\p{L}\p{N}]$/u.test(before)) return null
  const same = at(SAME_LINE, text, end)
  if (same && digitsIn(same[1]!) > 3) return { from: SAME_LINE.lastIndex - same[1]!.length, to: SAME_LINE.lastIndex - /[.)\]:]*$/.exec(same[1]!)![0].length }
  // Rótulo sozinho na linha, com o valor na de baixo, como o texto de uma página.
  if (!/(?:^|\n)(?![ \t]*\|)[^\n\t\d]{0,30}$/.test(before)) return null
  const next = at(NEXT_LINE, text, end)
  return next && digitsIn(next[1]!) > 2 ? { from: NEXT_LINE.lastIndex - next[1]!.length, to: NEXT_LINE.lastIndex } : null
}

const TAG_WINDOW = 2000
function inTag(text: string, from: number, name: string): Span | null {
  const close = text.slice(from, from + TAG_WINDOW).indexOf(`</${name}`)
  if (close < 0) return node(text, from)
  return text.slice(from, from + close).trim() ? { from, to: from + close } : null
}

/** Texto até a próxima marcação. */
function node(text: string, from: number): Span | null {
  let to = from
  while (to < text.length && text[to] !== '<') to++
  const [, start = '', value = ''] = /^([\s:=]*)([\s\S]*?)\s*$/.exec(text.slice(from, to).slice(0, NODE_SIZE))!
  return value ? { from: from + start.length, to: to - from > NODE_SIZE ? to : from + start.length + value.length } : null
}
const NODE_SIZE = 5000

/** Valor entre aspas, com ou sem barras antes delas. Sem a aspa que fecha, vai até o fim da linha. */
function quoted(text: string, from: number): Span | null {
  const [mark = '', bars = '', quote = ''] = /^(\\*)(["'`])/.exec(text.slice(from, from + 20)) ?? []
  if (!mark) return null
  const start = from + mark.length
  let run = 0
  for (let index = start; index < text.length; index++) {
    const char = text[index]!
    if (char === '\n') return { from: start, to: index }
    if (char === '\\') run++
    else {
      if (char === quote && (bars ? run <= bars.length : run % 2 === 0)) return { from: start, to: index - (bars ? run : 0) }
      run = 0
    }
  }
  return { from: start, to: text.length }
}

function valueAt(text: string, from: number, bars: string, inJson: boolean, inAddress: boolean): Span | null {
  if (text[from] === '<') {
    if (!at(TAGS, text, from)) return null
    return node(text, TAGS.lastIndex)
  }
  if (/^\\*["'`]/.test(text.slice(from, from + 20))) return quoted(text, from)
  if (/^(?:null|undefined)\b/.test(text.slice(from, from + 10))) return null
  const json = inJson ? `${bars}"${MASK}${bars}"` : MASK
  if (text[from] === '[' || text[from] === '{') return { from, to: bars ? closing(text, from) : valueEnd(text, from), text: json }
  if (inJson) {
    const to = valueEnd(text, from)
    return { from, to, text: json }
  }
  const first = at(TOKEN, text, from)
  if (!first || /[,;&|]/.test(first[1]!)) return null
  let to = TOKEN.lastIndex
  const numbers = /\d/.test(first[2]!)
  // Um número pode vir em grupos, e um nome, em várias palavras. O próximo campo da mesma linha fica.
  while (!inAddress) {
    const next = at(TOKEN, text, to)
    if (!next || at(KEY_AHEAD, text, to + next[1]!.length)) break
    if (numbers && (/[,;&|]/.test(next[1]!) || !/\d|^(?:[A-Z]{1,4}|[-–/.])$/.test(next[2]!))) break
    to += next[0].length
  }
  return { from, to: to - /[.)\]]*$/.exec(text.slice(Math.max(from + 1, to - 5), to))![0].length }
}

/** Fim de uma lista ou de um objeto dentro de um texto com aspas escapadas. */
function closing(text: string, from: number): number {
  let depth = 0
  for (let index = from; index < text.length; index++) {
    if (text[index] === '[' || text[index] === '{') depth++
    if ((text[index] === ']' || text[index] === '}') && --depth === 0) return index + 1
  }
  return text.length
}

/** Onde termina o valor JSON que começa em `at`. Em um texto cortado, no fim dele. */
export function valueEnd(text: string, at: number): number {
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
