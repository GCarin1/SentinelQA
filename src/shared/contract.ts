import { list, line, node, readerOf, readOpenApi, schemesOf, serversOf, VERBS, type Node } from './openapi'
import { METHODS, type LeafStep } from './steps'

export const CASE_KINDS = ['sucesso', 'obrigatorio', 'limite', 'acesso', 'inexistente'] as const
export type CaseKind = (typeof CASE_KINDS)[number]
export const CASE_LABEL: Record<CaseKind, string> = {
  sucesso: 'Sucesso',
  obrigatorio: 'Campo obrigatório ausente',
  limite: 'Limites, tipos e valores inválidos',
  acesso: 'Sem autorização',
  inexistente: 'Item inexistente',
}

export interface ContractCase {
  kind: CaseKind
  name: string
  /** Parâmetros de consulta, já no formato do endereço. */
  query: [string, string][]
  headers: Record<string, string>
  body: string | null
  status: number
  /** O contrato não declara a resposta esperada, e o status é o de costume. */
  guessed: boolean
}

export interface ContractOperation {
  method: string
  path: string
  /** Como a operação aparece no resumo em Conhecimento, para ligar o teste a ela. */
  rule: string
  /** Onde vai a credencial. Null quando a operação é aberta. */
  access: string | null
  cases: ContractCase[]
  /** Motivo de a operação não ter casos. */
  problem: string | null
}

/** Uma credencial que o contrato pede. */
export interface ContractAccess {
  name: string
  place: 'header' | 'query'
  key: string
  prefix: string
}

export interface Contract {
  title: string
  server: string
  access: ContractAccess[]
  /** Parâmetros que ficam no caminho, com o exemplo do contrato. */
  paths: Record<string, string>
  operations: ContractOperation[]
}

/** O que a pessoa escolhe antes de criar os testes. */
export interface ContractChoice {
  server: string
  /** Credencial por esquema do contrato. */
  access: Record<string, string>
  paths: Record<string, string>
  kinds: CaseKind[]
  /** Posições das operações escolhidas. */
  operations: number[]
}

const MAX_DEPTH = 8
/** Um texto ou uma lista maior que isto deixaria o teste ilegível. */
const MAX_TEXT = 5000
const MAX_ITEMS = 50
const TEXTS: Record<string, string> = {
  date: '2030-01-15',
  'date-time': '2030-01-15T12:00:00Z',
  time: '12:00:00Z',
  email: 'ana@exemplo.com',
  uuid: '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b',
  uri: 'https://exemplo.com',
  url: 'https://exemplo.com',
  hostname: 'exemplo.com',
  ipv4: '192.0.2.1',
  byte: 'dGVzdGU=',
}
const UNKNOWN_ID: Record<string, string> = { uuid: '00000000-0000-4000-8000-000000000000' }

const numberOf = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null)
const typeOf = (schema: Node): string => {
  const [name] = [schema['type']].flat().filter((item) => typeof item === 'string' && item !== 'null')
  return String(name ?? (schema['properties'] ? 'object' : schema['items'] ? 'array' : 'string'))
}
const textOf = (length: number) => 'teste '.repeat(Math.ceil(length / 6)).slice(0, length).replace(/ $/, 'e')

/** Menor e maior valores aceitos, com os limites que não entram já descontados. */
function range(schema: Node): { low: number | null; high: number | null } {
  const step = numberOf(schema['multipleOf']) ?? (typeOf(schema) === 'integer' ? 1 : 0.01)
  const bound = (limit: unknown, exclusive: unknown, sign: 1 | -1) => {
    const own = numberOf(exclusive)
    if (own !== null) return round(own + sign * step)
    const value = numberOf(limit)
    return value === null ? null : exclusive === true ? round(value + sign * step) : value
  }
  return { low: bound(schema['minimum'], schema['exclusiveMinimum'], 1), high: bound(schema['maximum'], schema['exclusiveMaximum'], -1) }
}
const round = (value: number) => Number(value.toFixed(6))

interface Variant {
  name: string
  kind: 'obrigatorio' | 'limite'
  valid: boolean
  value: unknown
}
const GONE = Symbol('ausente')

/** Lê um contrato OpenAPI 3 ou Swagger 2 e monta os casos de cada operação. Null para qualquer outro texto. */
export function contractOf(text: string): Contract | null {
  const root = readOpenApi(text)
  if (!root) return null
  const { resolve, schemaOf } = readerOf(root)

  const pick = (value: unknown): Node => {
    const schema = schemaOf(value)
    const options = [...list(schema['oneOf']), ...list(schema['anyOf'])].map((option) => schemaOf(option)).filter((option) => option['type'] !== 'null')
    return options.length ? { ...schema, ...options[0], properties: { ...node(schema['properties']), ...node(options[0]!['properties']) }, required: [...list(schema['required']), ...list(options[0]!['required'])] } : schema
  }
  /** Campos que o servidor preenche não vão no pedido. */
  const fieldsOf = (schema: Node) => Object.entries(node(schema['properties'])).flatMap(([name, value]) => (pick(value)['readOnly'] === true ? [] : [[name, pick(value)] as const]))
  const requiredOf = (schema: Node) => new Set(list(schema['required']))

  const sample = (schema: Node, depth = 0): unknown => {
    const [first] = list(schema['examples'])
    const given = [schema['example'], first, schema['const'], schema['default'], list(schema['enum'])[0]].find((value) => value !== undefined && value !== null)
    if (given !== undefined) return given
    switch (typeOf(schema)) {
      case 'object': {
        const required = requiredOf(schema)
        if (depth > MAX_DEPTH) return {}
        return Object.fromEntries(fieldsOf(schema).flatMap(([name, field]) => (required.has(name) ? [[name, sample(field, depth + 1)]] : [])))
      }
      case 'array':
        return depth > MAX_DEPTH ? [] : Array.from({ length: Math.min(MAX_ITEMS, Math.max(1, numberOf(schema['minItems']) ?? 1)) }, () => sample(pick(schema['items']), depth + 1))
      case 'integer':
      case 'number': {
        const { low, high } = range(schema)
        const step = numberOf(schema['multipleOf']) ?? 1
        return low !== null ? round(Math.ceil(low / step) * step) : high !== null && high < step ? high : step
      }
      case 'boolean':
        return true
      default: {
        const known = TEXTS[String(schema['format'])]
        if (known) return known
        const [low, high] = [numberOf(schema['minLength']) ?? 0, numberOf(schema['maxLength']) ?? Infinity]
        return textOf(Math.min(MAX_TEXT, Math.max(low, Math.min(high, 5))))
      }
    }
  }

  /** O que dá para trocar em um valor, sem o campo e com cada limite por dentro e por fora. */
  const variants = (schema: Node, name: string, required: boolean): Variant[] => {
    const out: Variant[] = []
    const add = (title: string, valid: boolean, value: unknown) => out.push({ kind: 'limite', name: title, valid, value })
    if (required) out.push({ kind: 'obrigatorio', name: `sem ${name}`, valid: false, value: GONE })
    const type = typeOf(schema)
    if (list(schema['enum']).length) {
      add(`${name} com um valor fora da lista`, false, type === 'string' ? 'valor-invalido' : 'texto')
      return out
    }
    if (type === 'integer' || type === 'number') {
      const step = numberOf(schema['multipleOf']) ?? (type === 'integer' ? 1 : 0.01)
      const { low, high } = range(schema)
      if (low !== null) {
        add(`${name} no mínimo, ${low}`, true, low)
        add(`${name} abaixo do mínimo, ${round(low - step)}`, false, round(low - step))
      }
      if (high !== null) {
        add(`${name} no máximo, ${high}`, true, high)
        add(`${name} acima do máximo, ${round(high + step)}`, false, round(high + step))
      }
      add(`${name} com texto no lugar do número`, false, 'texto')
    } else if (type === 'boolean') add(`${name} com texto no lugar de verdadeiro ou falso`, false, 'texto')
    else if (type === 'string') {
      const [low, high] = [numberOf(schema['minLength']), numberOf(schema['maxLength'])]
      // Com um padrão ou um formato, um texto só do tamanho certo ainda seria inválido.
      const free = schema['pattern'] === undefined && schema['format'] === undefined
      if (low && low <= MAX_TEXT) {
        if (free) add(`${name} com o mínimo de ${low} caracteres`, true, textOf(low))
        add(low === 1 ? `${name} vazio` : `${name} com ${low - 1} caracteres, abaixo do mínimo`, false, textOf(low - 1))
      }
      if (high !== null && high < MAX_TEXT) {
        if (free && high) add(`${name} com o máximo de ${high} caracteres`, true, textOf(high))
        add(`${name} com ${high + 1} caracteres, acima do máximo`, false, textOf(high + 1))
      }
      if (schema['format'] !== undefined && TEXTS[String(schema['format'])]) add(`${name} fora do formato ${String(schema['format'])}`, false, 'fora do formato')
    } else if (type === 'array') {
      const [low, high] = [numberOf(schema['minItems']), numberOf(schema['maxItems'])]
      const items = (length: number) => Array.from({ length }, () => sample(pick(schema['items']), 1))
      if (low && low <= MAX_ITEMS) add(low === 1 ? `${name} sem nenhum item` : `${name} com ${low - 1} itens, abaixo do mínimo`, false, items(low - 1))
      if (high !== null && high < MAX_ITEMS) add(`${name} com ${high + 1} itens, acima do máximo`, false, items(high + 1))
    }
    return out
  }

  /** Percorre o corpo e devolve uma cópia inteira para cada variação. */
  const bodies = (schema: Node, whole: unknown, depth = 0, path = ''): (Variant & { body: unknown })[] => {
    if (depth > 3) return []
    if (typeOf(schema) === 'array') {
      const [first, ...rest] = list(whole)
      return bodies(pick(schema['items']), first, depth + 1, `${path}[0]`).map((item) => ({ ...item, body: [item.body, ...rest] }))
    }
    if (typeOf(schema) !== 'object') return []
    const required = requiredOf(schema)
    const now = node(whole)
    return fieldsOf(schema).flatMap(([name, field]) => {
      const at = path ? `${path}.${name}` : name
      const put = (value: unknown) => (value === GONE ? Object.fromEntries(Object.entries(now).filter(([key]) => key !== name)) : { ...now, [name]: value })
      const inside = name in now ? bodies(field, now[name], depth + 1, at).map((item) => ({ ...item, body: put(item.body) })) : []
      return [...variants(field, at, required.has(name)).map((item) => ({ ...item, body: put(item.value) })), ...inside]
    })
  }

  const schemes = schemesOf(root)
  const access = new Map<string, ContractAccess>()
  /** Null quando a operação é aberta, e texto vazio quando o esquema não é aceito. */
  const accessOf = (value: unknown): string | null => {
    const options = list(value).map((option) => Object.keys(node(option)))
    if (!options.length || options.some((names) => !names.length)) return null
    for (const [name, ...others] of options) {
      const scheme = resolve(schemes[name!])
      const type = String(scheme['type'])
      const place = String(scheme['in'])
      if (others.length || (type === 'apiKey' && place !== 'header' && place !== 'query')) continue
      const basic = type === 'basic' || (type === 'http' && /^basic$/i.test(String(scheme['scheme'])))
      access.set(name!, type === 'apiKey' ? { name: name!, place: place as 'header', key: String(scheme['name']), prefix: '' } : { name: name!, place: 'header', key: 'Authorization', prefix: basic ? 'Basic ' : 'Bearer ' })
      return name!
    }
    return ''
  }

  const paths: Record<string, string> = {}
  const plain = (value: unknown) => (typeof value === 'object' && value !== null ? (Array.isArray(value) ? value.join(',') : JSON.stringify(value)) : String(value))

  const operations = Object.entries(node(root['paths'])).flatMap(([path, value]) => {
    const item = resolve(value)
    return VERBS.filter((verb) => (METHODS as readonly string[]).includes(verb.toUpperCase()) && Object.keys(node(item[verb])).length).map((verb): ContractOperation => {
      const operation = node(item[verb])
      // O parâmetro da operação vale mais que o do caminho com o mesmo nome.
      const params = [...new Map([...list(item['parameters']), ...list(operation['parameters'])].map((param) => resolve(param)).map((param) => [`${String(param['in'])} ${String(param['name'])}`, param])).values()]
      const withSchema = params.map((param) => {
        const schema = param['schema'] === undefined ? param : pick(param['schema'])
        return { name: String(param['name']), place: String(param['in']), required: param['required'] === true, schema: param['example'] === undefined ? schema : { ...schema, example: param['example'] } }
      })
      const summary = line(operation['summary'])
      const method = verb.toUpperCase()
      const made: ContractOperation = { method, path, rule: `${method} ${path}${summary && `: ${summary}`}${operation['deprecated'] === true ? ' (descontinuada)' : ''}`, access: null, cases: [], problem: null }

      const requestBody = resolve(operation['requestBody'])
      const formats = Object.entries(node(requestBody['content']))
      const json = formats.find(([format]) => /\bjson\b/i.test(format))
      const old = params.find((param) => param['in'] === 'body')
      const media = node(json?.[1])
      const bodySchema = json ? pick(media['schema']) : old ? pick(old['schema']) : null
      const must = requestBody['required'] === true || old?.['required'] === true
      if ((formats.length && !json) || withSchema.some(({ place }) => place === 'formData')) return { ...made, problem: 'o corpo não é JSON' }
      const reached = accessOf(operation['security'] ?? root['security'])
      if (reached === '') return { ...made, problem: 'a forma de autenticação não é aceita' }

      const declared = Object.keys(node(operation['responses']))
      const statusOf = (options: RegExp, usual: number): Pick<ContractCase, 'status' | 'guessed'> => {
        const found = declared.filter((status) => options.test(status)).sort()[0]
        return found === undefined ? { status: usual, guessed: true } : { status: /^\d{3}$/.test(found) ? Number(found) : usual, guessed: false }
      }
      const good = statusOf(/^2/, 200)
      const bad = statusOf(/^(400|422|4XX)$/i, 400)
      const given = Object.values(node(media['examples'])).map((example) => resolve(example)['value'])[0]
      const example = media['example'] ?? given
      const body = bodySchema && (example ?? sample(bodySchema))
      const query = withSchema.filter(({ place, required }) => place === 'query' && required).map(({ name, schema }): [string, string] => [name, plain(sample(schema))])
      const headers = Object.fromEntries(withSchema.filter(({ place, required }) => place === 'header' && required).map(({ name, schema }) => [name, plain(sample(schema))]))
      const slots = [...path.matchAll(/\{([^{}]+)\}/g)].map(([, name]) => name!)
      for (const name of slots) {
        const param = withSchema.find((one) => one.place === 'path' && one.name === name)
        paths[name] ??= plain(sample(param?.schema ?? { type: 'integer' }))
      }

      const base = { query, headers, body: bodySchema ? JSON.stringify(body) : null }
      const cases: ContractCase[] = [{ kind: 'sucesso', name: 'com dados válidos', ...base, ...good }]
      const outcome = (valid: boolean) => (valid ? good : bad)
      if (bodySchema && must) cases.push({ kind: 'obrigatorio', name: 'sem o corpo', ...base, body: null, ...bad })
      if (bodySchema) for (const { kind, name, valid, body: changed } of bodies(bodySchema, body)) cases.push({ kind, name, ...base, body: JSON.stringify(changed), ...outcome(valid) })
      for (const { name, place, required, schema } of withSchema) {
        if (place !== 'query') continue
        const others = query.filter(([key]) => key !== name)
        for (const one of variants(schema, name, required)) cases.push({ kind: one.kind, name: one.name, ...base, query: one.value === GONE ? others : [...others, [name, plain(one.value)]], ...outcome(one.valid) })
      }
      if (reached !== null) cases.push({ kind: 'acesso', name: 'sem a credencial', ...base, ...statusOf(/^40[13]$/, 401) })
      if (slots.length && declared.includes('404')) cases.push({ kind: 'inexistente', name: `com ${slots.at(-1)} que não existe`, ...base, status: 404, guessed: false })
      return { ...made, access: reached, cases }
    })
  })

  const [first = ''] = serversOf(root)
  const variables = node(node(list(root['servers'])[0])['variables'])
  const server = first.replace(/\{([^{}]+)\}/g, (whole, name: string) => String(node(variables[name])['default'] ?? whole))
  return { title: line(node(root['info'])['title'], 120) || 'API', server: /^https?:\/\//i.test(server) ? server : '', access: [...access.values()], paths, operations }
}

const encode = (value: string) => value.split(/(<[^<>]+>)/).map((part, index) => (index % 2 ? part : encodeURIComponent(part))).join('')

/** Id que o sistema não deve ter, do mesmo tipo do que a pessoa informou. */
const missingId = (value: string) => (/^\d+$/.test(value) ? '999999999' : /^[0-9a-f-]{36}$/i.test(value) ? UNKNOWN_ID['uuid']! : 'nao-existe')

export interface ContractTest {
  feature: string
  name: string
  rule: string
  steps: LeafStep[]
}

/** Um teste por caso escolhido. */
export function contractTests(contract: Contract, choice: ContractChoice): ContractTest[] {
  const server = choice.server.trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(server) || !URL.canParse(server)) throw new Error('Informe o endereço da API, com http ou https.')
  return choice.operations.flatMap((index) => {
    const operation = contract.operations[index]
    if (!operation) return []
    const scheme = contract.access.find(({ name }) => name === operation.access)
    const cases = operation.cases.filter(({ kind }) => choice.kinds.includes(kind))
    const credential = scheme ? (choice.access[scheme.name] ?? '').trim() : ''
    if (cases.some(({ kind }) => kind !== 'acesso') && scheme && !credential) throw new Error(`Informe a credencial de ${scheme.name}.`)
    return cases.map(({ kind, name, query, headers, body, status }): ContractTest => {
      const slots = [...operation.path.matchAll(/\{([^{}]+)\}/g)].map(([, slot]) => slot!)
      const path = operation.path.replace(/\{([^{}]+)\}/g, (_, slot: string) => {
        const value = (choice.paths[slot] ?? '').trim()
        if (!value) throw new Error(`Informe o valor de ${slot}.`)
        return encode(kind === 'inexistente' && slot === slots.at(-1) ? missingId(value) : value)
      })
      const signed = scheme && kind !== 'acesso' ? scheme : null
      const typed = signed && credential.toLowerCase().startsWith(signed.prefix.trim().toLowerCase() + ' ') ? credential.slice(signed.prefix.length).trim() : credential
      const search = [...query, ...(signed?.place === 'query' ? [[signed.key, typed] as [string, string]] : [])].map(([key, value]) => `${encodeURIComponent(key)}=${encode(value)}`).join('&')
      const all = { ...(body === null ? {} : { 'Content-Type': 'application/json' }), ...headers, ...(signed?.place === 'header' ? { [signed.key]: signed.prefix + typed } : {}) }
      return {
        feature: `${operation.method} ${operation.path}`,
        name,
        rule: operation.rule,
        steps: [{ action: 'requisicao', method: operation.method, url: `${server}${path}${search && `?${search}`}`, ...(Object.keys(all).length ? { headers: all } : {}), ...(body === null ? {} : { body }), status }],
      }
    })
  })
}
