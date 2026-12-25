import { parse } from 'yaml'

export type Node = Record<string, unknown>

export const VERBS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']
const TYPES: Record<string, string> = { string: 'texto', integer: 'inteiro', number: 'número', boolean: 'booleano', array: 'lista', object: 'objeto', null: 'nulo' }
/** Além disso o resumo deixa de ajudar, e esquemas recursivos não teriam fim. */
const MAX_DEPTH = 4

export const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && !Array.isArray(value)
export const node = (value: unknown): Node => (isNode(value) ? value : {})
export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
export const line = (value: unknown, limit = 500): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, limit) : '')

export function readOpenApi(text: string): Node | null {
  if (!/["']?(openapi|swagger)["']?\s*:/.test(text)) return null
  try {
    const root = text.trimStart().startsWith('{') ? JSON.parse(text) : parse(text)
    return isNode(root) && (root['openapi'] || root['swagger']) && isNode(root['paths']) ? root : null
  } catch {
    return null
  }
}

/** Segue as referências de um contrato. */
export function readerOf(root: Node) {
  const resolve = (value: unknown, hops = 0): Node => {
    const item = node(value)
    const ref = item['$ref']
    if (typeof ref !== 'string') return item
    if (!ref.startsWith('#/') || hops > 10) return { description: `definido em ${ref}` }
    let found: unknown = root
    for (const key of ref.slice(2).split('/')) found = node(found)[decode(key)]
    return resolve(found, hops + 1)
  }

  /** Junta as partes de um allOf em um esquema só. */
  const schemaOf = (value: unknown, hops = 0): Node => {
    const schema = resolve(value)
    const parts = list(schema['allOf'])
    if (!parts.length || hops > MAX_DEPTH) return schema
    return [...parts.map((part) => schemaOf(part, hops + 1)), { ...schema, allOf: undefined }].reduce<Node>(
      (all, part) => ({
        ...all,
        ...part,
        properties: { ...node(all['properties']), ...node(part['properties']) },
        required: [...list(all['required']), ...list(part['required'])],
      }),
      {},
    )
  }

  return { resolve, schemaOf }
}

/** Resume um contrato OpenAPI 3 ou Swagger 2, uma operação por parágrafo. Devolve null para qualquer outro texto. */
export function summarizeOpenApi(text: string): { title: string; content: string } | null {
  const root = readOpenApi(text)
  if (!root) return null

  const { resolve, schemaOf } = readerOf(root)

  /** Esquemas que um valor cita. */
  const refsOf = (value: unknown): string[] => {
    const item = node(value)
    return [item['$ref'], ...list(item['allOf']).map((part) => node(part)['$ref']), ...(item['items'] === undefined ? [] : refsOf(item['items']))].filter((ref) => typeof ref === 'string')
  }

  const typeOf = (schema: Node, depth: number, open: string[] = []): string => {
    const options = [...list(schema['oneOf']), ...list(schema['anyOf'])]
    if (options.length) {
      return depth > MAX_DEPTH ? 'variável' : `um destes: ${options.map((option) => (refsOf(option).some((ref) => open.includes(ref)) ? 'objeto' : typeOf(schemaOf(option), depth + 1, [...open, ...refsOf(option)]))).join(' ou ')}`
    }
    const names = [schema['type']].flat().filter((name): name is string => typeof name === 'string')
    const isList = names.includes('array') || schema['items'] !== undefined
    if (isList) return depth > MAX_DEPTH ? 'lista' : `lista de ${typeOf(schemaOf(schema['items']), depth + 1, open)}${rules(schema)}`
    const base = names.map((name) => TYPES[name] ?? name).join(' ou ') || (schema['properties'] ? 'objeto' : 'qualquer tipo')
    return `${base}${rules(schema)}`
  }

  /** Uma linha por campo, com os campos internos recuados. Um esquema já aberto no caminho não abre de novo. */
  const fields = (schema: Node, depth: number, open: string[]): string[] => {
    const required = new Set(list(schema['required']))
    return Object.entries(node(schema['properties'])).flatMap(([name, value]) => {
      const field = schemaOf(value)
      const inner = field['items'] === undefined ? field : schemaOf(field['items'])
      const about = line(field['description'], 200)
      const refs = refsOf(value)
      return [
        `${'  '.repeat(depth)}- ${name}${required.has(name) ? ' (obrigatório)' : ''}: ${typeOf(field, depth, [...open, ...refs])}${about && `. ${about}`}`,
        ...(depth < MAX_DEPTH && !refs.some((ref) => open.includes(ref)) ? fields(inner, depth + 1, [...open, ...refs]) : []),
      ]
    })
  }

  const body = (title: string, value: unknown): string[] => {
    if (value === undefined) return []
    const schema = schemaOf(value)
    const inner = schema['items'] === undefined ? schema : schemaOf(schema['items'])
    return [`${title}: ${typeOf(schema, 0, refsOf(value))}`, ...fields(inner, 1, refsOf(value))]
  }

  /** Esquema do primeiro formato de um `content` do OpenAPI 3. */
  const contentOf = (value: unknown): { format: string; schema: unknown } | null => {
    const [first] = Object.entries(node(value))
    return first ? { format: first[0], schema: node(first[1])['schema'] ?? {} } : null
  }

  const securityOf = (value: unknown): string => {
    const options = list(value).map((option) => Object.keys(node(option)).join(' e '))
    return options.map((option) => option || 'nenhuma').join(' ou ') || 'nenhuma'
  }

  const operations = Object.entries(node(root['paths'])).flatMap(([path, value]) => {
    const item = resolve(value)
    return VERBS.filter((verb) => isNode(item[verb])).map((verb) => {
      const operation = node(item[verb])
      const summary = line(operation['summary'])
      const description = line(operation['description'], 1000)
      const params = [...list(item['parameters']), ...list(operation['parameters'])].map((param) => resolve(param))
      const requestBody = resolve(operation['requestBody'])
      const content = contentOf(requestBody['content'])
      const security = operation['security'] ?? root['security']
      return [
        `${verb.toUpperCase()} ${path}${summary && `: ${summary}`}${operation['deprecated'] === true ? ' (descontinuada)' : ''}`,
        ...(description && description !== summary ? [description] : []),
        ...(security === undefined ? [] : [`Autenticação: ${securityOf(security)}`]),
        ...params
          .filter((param) => param['in'] !== 'body')
          .map((param) => {
            // No Swagger 2 o tipo fica no próprio parâmetro.
            const schema = param['schema'] === undefined ? param : schemaOf(param['schema'])
            const about = line(param['description'], 200)
            return `- parâmetro ${String(param['name'])} (${String(param['in'])}${param['required'] === true ? ', obrigatório' : ''}): ${typeOf(schema, 0)}${about && `. ${about}`}`
          }),
        ...params.filter((param) => param['in'] === 'body').flatMap((param) => body('Corpo', param['schema'])),
        ...(content ? body(`Corpo${requestBody['required'] === true ? ' obrigatório' : ''} (${content.format})`, content.schema) : []),
        ...Object.entries(node(operation['responses'])).flatMap(([status, raw]) => {
          const response = resolve(raw)
          const title = `Resposta ${status}${line(response['description'], 200) && ` (${line(response['description'], 200)})`}`
          const schema = response['schema'] ?? contentOf(response['content'])?.schema
          return schema === undefined ? [title] : body(title, schema)
        }),
      ].join('\n')
    })
  })

  const info = node(root['info'])
  const title = line(info['title'], 120) || 'API'
  const servers = serversOf(root)
  const schemes = schemesOf(root)
  const header = [
    `API ${title}${info['version'] === undefined ? '' : `, versão ${String(info['version'])}`}`,
    line(info['description'], 1000),
    servers.length ? `Servidores: ${servers.join(', ')}` : '',
    ...Object.entries(schemes).map(([name, value]) => {
      const scheme = resolve(value)
      const detail = [scheme['type'], scheme['scheme'], scheme['in'] && `${String(scheme['in'])} ${String(scheme['name'])}`].filter(Boolean)
      return `Autenticação ${name}: ${detail.join(', ')}`
    }),
  ]
  return { title: `API ${title}`, content: [header.filter(Boolean).join('\n'), ...operations].join('\n\n') }
}

/** Endereços da API, na ordem do contrato. */
export const serversOf = (root: Node): string[] =>
  (root['swagger']
    ? [root['host'] ? `${String(list(root['schemes'])[0] ?? 'https')}://${String(root['host'])}${line(root['basePath'])}` : line(root['basePath'])]
    : list(root['servers']).map((server) => line(node(server)['url']))
  ).filter(Boolean)

export const schemesOf = (root: Node): Node => ({ ...node(root['securityDefinitions']), ...node(node(root['components'])['securitySchemes']) })

function decode(key: string): string {
  try {
    return decodeURIComponent(key).replace(/~1/g, '/').replace(/~0/g, '~')
  } catch {
    return key
  }
}

/** Limites e formatos: é deles que saem os testes de borda. */
function rules(schema: Node): string {
  const { enum: values, minLength, maxLength, minItems, maxItems, minimum, maximum, exclusiveMinimum, exclusiveMaximum, pattern, format } = schema
  const out: string[] = []
  const range = (low: unknown, high: unknown, unit: string) => {
    if (low !== undefined && high !== undefined) out.push(`de ${String(low)} a ${String(high)}${unit}`)
    else if (low !== undefined) out.push(`mínimo ${String(low)}${unit}`)
    else if (high !== undefined) out.push(`máximo ${String(high)}${unit}`)
  }
  if (format !== undefined) out.push(`formato ${String(format)}`)
  range(minLength, maxLength, ' caracteres')
  range(minItems, maxItems, ' itens')
  range(minimum, maximum, '')
  // No OpenAPI 3.0 é um booleano ao lado do limite; no 3.1 é o próprio limite.
  if (exclusiveMinimum === true || exclusiveMaximum === true) out.push('limite não incluído')
  if (typeof exclusiveMinimum === 'number') out.push(`maior que ${exclusiveMinimum}`)
  if (typeof exclusiveMaximum === 'number') out.push(`menor que ${exclusiveMaximum}`)
  if (pattern !== undefined) out.push(`padrão ${String(pattern)}`)
  if (Array.isArray(values)) out.push(`valores ${values.slice(0, 30).map(String).join(', ')}`)
  if (schema['nullable'] === true) out.push('aceita nulo')
  return out.length ? ` (${out.join('; ')})` : ''
}
