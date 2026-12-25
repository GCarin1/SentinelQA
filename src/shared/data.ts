import type { Environment } from './environments'
import type { FieldCheck } from './response'
import { savedNames, type LeafStep, type Step, type TestCase } from './steps'

/** Tabela de exemplos de um Esquema do Cenário. */
export interface Examples {
  columns: string[]
  /** Uma execução por linha, com um valor por coluna. */
  rows: string[][]
}

/** Valor próprio de um ambiente, usado nos passos como <nome>. */
export interface Datum {
  name: string
  value: string
  secret: boolean
}

const PLACEHOLDER = /<([^<>]+)>/g

export function checkName(name: string): string {
  const text = name.trim()
  if (!text) throw new Error('Dê um nome ao dado.')
  if (/[<>|"\n]/.test(text)) throw new Error(`O nome ${text} não pode ter < > | nem aspas.`)
  return text
}

/** Textos do passo em que um dado pode aparecer. */
function texts(step: Step): string[] {
  switch (step.action) {
    case 'abrir':
      return [step.url]
    case 'requisicao':
      return [step.url, step.body ?? '', step.contains ?? '', ...Object.values(step.headers ?? {}), ...(step.fields ?? []).map(({ value }) => value)]
    case 'simular':
      return [step.url, step.body ?? '']
    case 'ver-evento':
      return (step.params ?? []).map(({ value }) => value)
    case 'usar':
      return Object.values(step.values)
    default:
      return 'value' in step ? [step.value] : []
  }
}

const uses = (step: Step, name: string): boolean => texts(step).some((text) => text.includes(`<${name}>`))

/** Confere a tabela contra os passos que a usam. */
export function checkExamples({ columns, rows }: Examples, steps: Step[]): Examples {
  const names = columns.map(checkName)
  if (names.length === 0) throw new Error('A tabela de exemplos precisa de ao menos uma coluna.')
  if (rows.length === 0) throw new Error('A tabela de exemplos precisa de ao menos uma linha.')
  const repeated = names.find((name, index) => names.indexOf(name) !== index)
  if (repeated) throw new Error(`A coluna ${repeated} está repetida.`)
  const unused = names.find((name) => !steps.some((step) => uses(step, name)))
  if (unused) throw new Error(`Nenhum passo usa a coluna ${unused}. Escreva <${unused}> no valor de um passo.`)
  return { columns: names, rows: rows.map((row) => names.map((_, index) => row[index] ?? '')) }
}

/** Conferências que passariam sempre com um texto vazio. Em uma lista, o vazio é a opção sem texto. */
const NEEDS_TEXT = ['ver-texto', 'nao-ver-texto', 'ver-url', 'ver-valor']

/** Recusa uma linha que deixa uma conferência sem texto. */
export function checkCells(examples: Examples, steps: Step[]): Examples {
  examples.rows.forEach((row, line) => {
    for (const [index, step] of steps.entries()) {
      if (!NEEDS_TEXT.includes(step.action) || !('value' in step)) continue
      const empty = examples.columns.filter((name, column) => step.value.includes(`<${name}>`) && !row[column]?.trim())
      const text = empty.reduce((all, name) => all.replaceAll(`<${name}>`, ''), step.value)
      if (empty.length && !text.trim()) throw new Error(`Linha ${line + 1} dos exemplos: preencha ${empty.join(' e ')}, que o passo ${index + 1} confere.`)
    }
  })
  return examples
}

/** Células de um trecho copiado de uma planilha. O Excel põe entre aspas as que têm quebra de linha. */
function cellsOf(text: string): string[][] {
  const rows: string[][] = [[]]
  for (const [, quoted, plain = '', end] of text.replace(/\r\n?/g, '\n').replace(/\n$/, '').matchAll(/(?:"((?:[^"]|"")*)"(?=[\t\n]|$)|([^\t\n]*))(\t|\n|$)/g)) {
    rows.at(-1)!.push(quoted === undefined ? plain : quoted.replaceAll('""', '"'))
    if (end === '\n') rows.push([])
    if (end === '') break
  }
  return rows
}

/**
 * Cola células a partir de uma posição e aumenta a tabela quando falta espaço. `line` -1 é o cabeçalho.
 * Devolve null para um texto de uma célula só, que é uma colagem comum.
 */
export function pasteCells({ columns, rows }: Examples, text: string, line: number, column: number): Examples | null {
  const cells = cellsOf(text)
  if (cells.length === 1 && cells[0]!.length === 1) return null
  const width = Math.max(columns.length, column + Math.max(...cells.map((row) => row.length)))
  const height = Math.max(rows.length, line + cells.length)
  // Posição 0 é o cabeçalho.
  const grid = [columns, ...Array.from({ length: height }, (_, index) => rows[index] ?? [])].map((row) => Array.from({ length: width }, (_, index) => row[index] ?? ''))
  cells.forEach((row, down) => row.forEach((cell, right) => (grid[line + 1 + down]![column + right] = cell)))
  return { columns: grid[0]!, rows: grid.slice(1) }
}

/** Dados de todos os ambientes e os que valem em qualquer um. */
/** Senhas cadastradas pelo nome, mas sem valor neste computador. */
export const missingSecrets = (data: Datum[]): number => data.filter(({ secret, value }) => secret && !value).length

export const allData = ({ environments, data }: { environments: Environment[]; data?: Datum[] }): Datum[] => [...(data ?? []), ...environments.flatMap((item) => item.data ?? [])]

/** Dados que valem no ambiente escolhido. O do ambiente vence o geral de mesmo nome. */
export const dataIn = ({ environments, data }: { environments: Environment[]; data?: Datum[] }, environment: string): Datum[] => {
  const own = environments.find(({ name }) => name === environment)?.data ?? []
  return [...(data ?? []).filter(({ name }) => !own.some((item) => item.name === name)), ...own]
}

/** Nomes que algum ambiente define, ou que valem em qualquer um. */
export const dataNames = (environments: Environment[], data: Datum[] = []): string[] => [...new Set(allData({ environments, data }).map(({ name }) => name))]

const inJson = (value: string) => JSON.stringify(value).slice(1, -1)
const isJson = (text: string) => /^\s*[[{]/.test(text)
/** Um formulário ou um XML leva o valor como ele é. */
const bodyCode = (body: string) => (isJson(body) || /^\s*"/.test(body) ? inJson : undefined)

const mapValues = (map: Record<string, string>, change: (value: string, name: string) => string): Record<string, string> =>
  Object.fromEntries(Object.entries(map).map(([name, value]) => [name, change(value, name)]))
const mapFields = (fields: FieldCheck[], change: (value: string) => string): FieldCheck[] => fields.map(({ path, value }) => ({ path, value: change(value) }))

/** Troca os textos de um passo em que um dado pode aparecer. Dentro de um corpo JSON, o valor entra codificado. */
export function mapTexts(step: LeafStep, swap: (text: string, encode?: (value: string) => string) => string): LeafStep {
  switch (step.action) {
    case 'abrir':
      return { ...step, url: swap(step.url) }
    case 'requisicao':
      return {
        ...step,
        url: swap(step.url),
        ...(step.headers && { headers: mapValues(step.headers, (value) => swap(value)) }),
        ...(step.body === undefined ? {} : { body: swap(step.body, bodyCode(step.body)) }),
        ...(step.contains === undefined ? {} : { contains: swap(step.contains) }),
        ...(step.fields && { fields: mapFields(step.fields, (value) => swap(value)) }),
      }
    case 'simular':
      return { ...step, url: swap(step.url), ...(step.body === undefined ? {} : { body: swap(step.body, bodyCode(step.body)) }) }
    case 'enviar-arquivo':
      return { ...step, name: swap(step.name), ...(step.content === undefined ? {} : { content: swap(step.content) }) }
    case 'ver-evento':
      return step.params ? { ...step, params: mapFields(step.params, (value) => swap(value)) } : step
    default:
      return 'value' in step ? { ...step, value: swap(step.value) } : step
  }
}

/** Passos prontos para executar, uma lista por linha de exemplo. Métodos já vêm abertos. */
export function resolveSteps({ steps, examples }: { steps: LeafStep[]; examples?: Examples | null }, environments: Environment[], environment: string, general: Datum[] = []): LeafStep[][] {
  const known = new Set(dataNames(environments, general))
  const data = new Map(dataIn({ environments, data: general }, environment).map((item) => [item.name, item]))
  const valueOf = (name: string): string => {
    const item = data.get(name)
    if (!item && !environment) throw new Error(`Este teste usa o dado ${name}. Escolha um ambiente para executar.`)
    if (item && item.secret && !item.value && general.includes(item)) throw new Error(`Preencha o dado ${name} em Testes, na parte Dados.`)
    if (!item || (item.secret && !item.value)) throw new Error(`Informe o dado ${name} do ambiente ${environment} em Testes, na parte Dados.`)
    return item.value
  }
  const fill = (row: Map<string, string>) => (text: string, encode: (value: string) => string = String) =>
    text.replace(PLACEHOLDER, (literal, name: string) => {
      const example = row.get(name)
      // Uma célula pode trazer o nome de um dado, como o de uma senha.
      if (example !== undefined) return encode(example.replace(PLACEHOLDER, (cell, inner: string) => (data.has(inner) ? valueOf(inner) : cell)))
      // Um texto como <script> faz parte do teste, não é um dado.
      if (!known.has(name)) return literal
      return encode(valueOf(name))
    })
  return (examples?.rows ?? [[]]).map((row, line, all) => {
    const swap = fill(new Map((examples?.columns ?? []).map((name, index) => [name, row[index] ?? ''])))
    return steps.map((step, index) => {
      const taken = step.action === 'requisicao' && step.save?.find(({ name }) => known.has(name) || examples?.columns.includes(name))
      if (taken) throw new Error(`O passo ${index + 1} guarda um valor como ${taken.name}, que já é o nome de um dado. Use outro nome.`)
      const ready = mapTexts(step, swap)
      // Também vale para um valor vazio que chegou por um fluxo ou por um dado do ambiente.
      if (NEEDS_TEXT.includes(step.action) && 'value' in step && step.value.trim() && !('value' in ready && ready.value.trim()))
        throw new Error(`${all.length > 1 ? `Linha ${line + 1} dos exemplos: o` : 'O'} passo ${index + 1} ficou sem texto. Preencha ${step.value.trim()}.`)
      return ready
    })
  })
}

const SECRET_NAME =
  /senha|segredo|passw|passphrase|passcode|\bpwd\b|token|secret|credential|authorization|cookie|(api|private)[-_ ]?key|^x-(auth|session)|session[-_ ]?id|card[-_ ]?number|numero[-_ ]?cartao|^(pass|otp|pin|jwt|sid|cvv|cvc)( \d+)?$/i

export const isSecretName = (name: string): boolean => SECRET_NAME.test(name)

const SCHEME = /^(?:(?:Bearer|Basic|Token|ApiKey)(?:\s+|$))?/i

/** Cabeçalho que leva uma credencial, separado do tipo que vem antes dela, como Bearer. */
export function secretHeader(name: string, value: string): { scheme: string; secret: string } | null {
  if (!isSecretName(name)) return null
  const scheme = SCHEME.exec(value)![0]
  return { scheme, secret: value.slice(scheme.length) }
}

const inUrl = /((?:^|[?&#])[^=&?#\s"{}:/]+=)([^&#"\s]*)/g
/** Usuário e senha antes do endereço. */
const inHost = /(\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@"'<>]+:)([^\s/@"'<>]+)(?=@)/gi
const inXml = /(<([\w:.-]+)(?:\s[^<>]*)?>)([^<>]+)(?=<\/\2\s*>)/g
const inJsonText = /("(?:[^"\\]|\\.)*"\s*:\s*")((?:[^"\\]|\\.)*)(?=")/g
const inJsonNumber = /("(?:[^"\\]|\\.)*"\s*:\s*)(-?\d[\d.eE+-]*)/g
const keyOf = (part: string) => part.replace(/^[?&#"]|["=:\s]+$/g, '')
/** Dentro de um campo secreto, o que só descreve o valor não é segredo. */
const DESCRIBES = /^(type|tipo|name|nome|kind|scheme|id|exp|iat|expires.*|expira.*)$/i

type Swap = (value: string) => string
type AsNumber = (next: string) => string

/** Percorre um JSON completo sem mexer na escrita dele. Devolve null quando o texto não é um. Um nome de dado sem aspas vale como valor. */
function swapInJson(text: string, swap: Swap, number: AsNumber, encoded: boolean): string | null {
  let at = 0
  let out = ''
  const take = (pattern: RegExp): string | null => {
    pattern.lastIndex = at
    const found = pattern.exec(text)?.[0] ?? null
    if (found !== null) at += found.length
    return found
  }
  const space = () => void (out += take(/\s*/y) ?? '')
  const char = (wanted: string): boolean => {
    if (text[at] !== wanted) return false
    out += wanted
    at++
    return true
  }
  const TEXT = /"(?:[^"\\\u0000-\u001f]|\\.)*"/y
  const change = (raw: string, secret: boolean): string => {
    const plain: string = JSON.parse(raw)
    const inner = raw.slice(1, -1)
    if (secret) {
      if (!plain) return raw
      if (!encoded) return `"${swap(inner)}"`
      const next = swap(plain)
      return next === plain ? raw : JSON.stringify(next)
    }
    // Um texto pode trazer outro JSON ou um endereço. Ao rodar, só o corpo de fora é codificado.
    const next =
      encoded || inner === plain
        ? swapSecrets(plain, swap, number)
        : swapSecrets(plain, (value) => {
            const written = inJson(value)
            const changed = swap(written)
            return changed === written ? value : changed
          }, number)
    return next === plain ? raw : JSON.stringify(next)
  }
  const value = (secret: boolean): boolean => {
    space()
    if (char('{')) {
      space()
      if (char('}')) return true
      do {
        space()
        const key = take(TEXT)
        if (key === null) return false
        out += key
        space()
        const name: string = JSON.parse(key)
        if (!char(':') || !value(isSecretName(name) || (secret && !DESCRIBES.test(name)))) return false
        space()
      } while (char(','))
      return char('}')
    }
    if (char('[')) {
      space()
      if (char(']')) return true
      do {
        if (!value(secret)) return false
        space()
      } while (char(','))
      return char(']')
    }
    const found = take(TEXT)
    if (found !== null) {
      out += change(found, secret)
      return true
    }
    const digits = take(/-?\d[\d.eE+-]*/y)
    if (digits !== null) {
      const next = secret ? swap(digits) : digits
      out += next === digits ? digits : number(next)
      return true
    }
    const word = take(/true|false|null|<[^<>]+>/y)
    out += word ?? ''
    return word !== null
  }
  try {
    if (!value(false)) return null
    space()
    return at === text.length ? out : null
  } catch {
    // Um texto com escape inválido, ou aninhado demais.
    return null
  }
}

/**
 * Troca o valor de cada campo com nome de senha em um endereço, formulário, XML ou JSON, inclusive em listas e objetos.
 * `number` escreve o que entra no lugar de um número. Com `encoded`, `swap` recebe e devolve o valor como ele é, sem os escapes do JSON.
 */
export function swapSecrets(text: string, swap: Swap, number: AsNumber = (next) => `"${next}"`, encoded = false): string {
  const json = isJson(text) ? swapInJson(text, swap, number, encoded) : null
  if (json !== null) return json
  const change = (all: string, key: string, value: string) => (value && isSecretName(keyOf(key)) ? key + swap(value) : all)
  return text
    .replace(inHost, (_, start: string, value: string) => start + swap(value))
    .replace(inUrl, change)
    .replace(inXml, (all, tag: string, name: string, value: string) => (value.trim() && isSecretName(name) ? tag + swap(value) : all))
    .replace(inJsonText, change)
    .replace(inJsonNumber, (all, key: string, value: string) => {
      if (!isSecretName(keyOf(key))) return all
      const next = swap(value)
      return key + (next === value ? value : number(next))
    })
}

/** Conferência de um campo com nome de senha, como data.token. */
const secretField = ({ path }: FieldCheck): boolean => path.split(/[.[\]]+/).some(isSecretName)

/** Troca as senhas que estão no meio dos textos de um passo que fala com o servidor. Os cabeçalhos ficam de fora. */
export function swapInner<S extends Step>(step: S, swap: Swap, number?: AsNumber): S {
  if (step.action !== 'abrir' && step.action !== 'requisicao' && step.action !== 'simular' && step.action !== 'ver-evento') return step
  const headers = step.action === 'requisicao' ? step.headers : undefined
  const next = mapTexts(step, (text, encode) => swapSecrets(text, swap, number, encode !== undefined))
  const cover = (fields: FieldCheck[]) => fields.map((field) => (field.value && secretField(field) ? { ...field, value: swap(field.value) } : field))
  if (next.action === 'requisicao') return { ...next, ...(headers && { headers }), ...(next.fields && { fields: cover(next.fields) }) } as S
  return (next.action === 'ver-evento' && next.params ? { ...next, params: cover(next.params) } : next) as S
}

/** Valores de senha dentro do endereço, do corpo e das conferências do passo. */
export function innerSecrets(step: Step): string[] {
  const found: string[] = []
  swapInner(step, (value) => (found.push(value), value))
  return found
}

/** Senhas escritas no passo, em qualquer lugar dele. */
export const secretValues = (step: Step): string[] => [...fieldSecrets(step), ...innerSecrets(step)]

/** Senhas em um campo só delas: o valor digitado, um cabeçalho ou um parâmetro de fluxo. */
export const fieldSecrets = (step: Step): string[] => {
  if (step.action === 'preencher') return step.secret ? [step.value] : []
  if (step.action === 'requisicao') return Object.entries(step.headers ?? {}).flatMap(([name, value]) => secretHeader(name, value)?.secret ?? [])
  return step.action === 'usar' ? (step.secret ?? []).map((name) => step.values[name] ?? '') : []
}

/** Colunas digitadas em campos de senha, ou com nome de senha: uma requisição não diz que o valor é secreto. */
export const secretColumns = ({ steps, examples }: Pick<TestCase, 'steps' | 'examples'>): string[] =>
  (examples?.columns ?? []).filter((name) => isSecretName(name) || steps.some((step) => secretValues(step).some((value) => value.includes(`<${name}>`))))

/** Senhas não acompanham um teste que sai do computador. `data` são os nomes de dados dos ambientes. */
export function withoutSecrets<T extends Pick<TestCase, 'steps' | 'examples'>>(test: T, data: string[] = []): T {
  const { examples } = test
  const names = [...(examples?.columns ?? []), ...data, ...savedNames([test])].map((name) => `<${name}>`)
  const hidden = secretColumns(test)
  // Fica só o nome de um dado.
  const keep = (value: string) => value.match(/<[^<>]+>/g)?.filter((name) => names.includes(name)).join('') ?? ''
  return {
    ...test,
    // O nome do dado pode sair; o valor, não.
    steps: test.steps.map((step) => {
      if (step.action === 'preencher') return step.secret ? { ...step, value: keep(step.value) } : step
      step = swapInner(step, keep)
      if (step.action === 'requisicao' && step.headers) {
        const clean = (value: string, name: string) => {
          const found = secretHeader(name, value)
          return found ? found.scheme + keep(found.secret) : value
        }
        return { ...step, headers: mapValues(step.headers, clean) }
      }
      if (step.action !== 'usar' || !step.secret?.length) return step
      const values = Object.entries(step.values).map(([name, value]) => [name, step.secret!.includes(name) ? keep(value) : value])
      return { ...step, values: Object.fromEntries(values) }
    }),
    ...(examples && hidden.length
      ? { examples: { ...examples, rows: examples.rows.map((row) => row.map((cell, index) => (hidden.includes(examples.columns[index]!) ? '' : cell))) } }
      : {}),
  }
}

/** Um valor nas formas em que ele aparece: como foi digitado, em endereço, em formulário, em JSON e na frase do passo. */
function anyForm(value: string): string {
  const pattern = value.replace(/\s+|[^\s]/gu, (part) => {
    if (/\s/.test(part)) return '(?:\\s|\\+|%20|%0[9AaDd]|\\\\[nrt])+'
    const bytes = [...new TextEncoder().encode(part)].map((byte) => `%${byte.toString(16).padStart(2, '0').replace(/[a-f]/g, (hex) => `[${hex}${hex.toUpperCase()}]`)}`).join('')
    // O passo troca aspas duplas por simples, e o JSON põe uma barra antes.
    const typed = /["']/.test(part) ? `\\\\?["']` : part === '\\' ? '\\\\{1,2}' : part.replace(/[.*+?^${}()|[\]/]/g, '\\$&')
    return `(?:${typed}|${bytes})`
  })
  // Um valor de um ou dois caracteres só conta sozinho, para não estragar as outras palavras.
  return value.length > 2 ? pattern : `(?<![\\p{L}\\d])${pattern}(?![\\p{L}\\d])`
}

/** Tira as senhas usadas na execução de um texto que será guardado ou relatado. */
export function redact(message: string, test: Pick<TestCase, 'steps' | 'examples'>, data: Datum[]): string {
  const hidden = secretColumns(test)
  const cells = (test.examples?.rows ?? []).flatMap((row) => row.filter((_, index) => hidden.includes(test.examples!.columns[index]!)))
  // A senha pode estar escrita no próprio passo. Um nome de dado, como <senha>, não é segredo.
  const typed = test.steps.flatMap(secretValues).filter((value) => !/<[^<>]+>/.test(value))
  const secrets = [...cells, ...typed, ...data.filter(({ secret }) => secret).map(({ value }) => value)]
    .filter((value) => value.trim())
    // Uma senha que contém outra sai primeiro.
    .sort((a, b) => b.length - a.length)
  // Uma passada só, para não trocar um pedaço do texto que entrou no lugar.
  return secrets.length ? message.replace(new RegExp(secrets.map(anyForm).join('|'), 'gu'), 'a senha de teste') : message
}

/** Tira de um texto as senhas de tudo o que está salvo: passos, tabelas de exemplos e dados dos ambientes. */
export function secretCleaner(items: { steps: Step[]; examples?: Examples | null | undefined }[], data: Datum[]): (text: string) => string {
  const cells = items.flatMap(({ steps, examples }) => {
    if (!examples) return []
    const hidden = secretColumns({ steps, examples } as Pick<TestCase, 'steps' | 'examples'>)
    return examples.rows.flatMap((row) => row.filter((_, index) => hidden.includes(examples.columns[index]!)))
  })
  const all = [...data, ...cells.map((value) => ({ name: '', value, secret: true }))]
  const steps = items.flatMap((item) => item.steps)
  return (text) => redact(text, { steps, examples: null }, all)
}

/**
 * Transforma um caminho percorrido em Esquema do Cenário: os valores da primeira linha, usados nos passos, dão lugar ao nome da coluna.
 * Lança o motivo quando a tabela não combina com os passos.
 */
export function withExamples(steps: Step[], { columns, rows }: Examples): Pick<TestCase, 'steps' | 'examples'> {
  const [used] = rows
  if (!used || rows.length < 2) throw new Error('A tabela de exemplos precisa de ao menos duas linhas.')
  if (used.some((value) => !value)) throw new Error('A primeira linha de exemplos tem um valor vazio.')
  if (new Set(used).size !== used.length) throw new Error('A primeira linha de exemplos repete um valor.')
  const wrong = rows.findIndex((row) => row.length !== columns.length)
  if (wrong >= 0) throw new Error(`A linha ${wrong + 1} dos exemplos não tem um valor por coluna.`)
  const next = nameValues(steps, columns.map((name, index) => ({ name, value: used[index]! })))
  return { steps: next, examples: checkExamples({ columns, rows }, next) }
}

/** Troca, nos passos, cada valor pelo nome dele escrito como <nome>. */
export function nameValues<T extends Step>(steps: T[], values: { name: string; value: string }[]): T[] {
  if (!values.length) return steps
  // O valor mais longo sai primeiro: "Bem-vinda, Gerente" antes de "Gerente".
  const pairs = values.map(({ name, value }) => ({ name: checkName(name), value })).sort((a, b) => b.value.length - a.value.length)
  const names = new Map(pairs.map(({ name, value }) => [value, `<${name}>`]))
  // Uma passada só, para um valor não ser trocado dentro do nome de uma coluna.
  const pattern = new RegExp(`(?<![\\p{L}\\d])(?:${pairs.map(({ value }) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\d])`, 'gu')
  const inside = (text: string) => text.replace(pattern, (found) => names.get(found)!)
  const swap = (step: Step): Step => {
    switch (step.action) {
      case 'preencher':
      case 'selecionar':
        return { ...step, value: names.get(step.value) ?? step.value }
      case 'ver-texto':
      case 'nao-ver-texto':
      case 'ver-valor':
        return { ...step, value: inside(step.value) }
      case 'requisicao':
        return {
          ...step,
          ...(step.headers && { headers: mapValues(step.headers, inside) }),
          ...(step.body === undefined ? {} : { body: inside(step.body) }),
          ...(step.contains === undefined ? {} : { contains: inside(step.contains) }),
          ...(step.fields && { fields: mapFields(step.fields, inside) }),
        }
      case 'simular':
        return step.body === undefined ? step : { ...step, body: inside(step.body) }
      case 'ver-evento':
        return step.params ? { ...step, params: mapFields(step.params, inside) } : step
      case 'usar':
        return { ...step, values: Object.fromEntries(Object.entries(step.values).map(([name, value]) => [name, names.get(value) ?? inside(value)])) }
      default:
        return step
    }
  }
  return steps.map((step) => swap(step) as T)
}
