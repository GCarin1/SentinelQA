/** Campo da resposta que um teste de API confere. */
export interface FieldCheck {
  /** Caminho no JSON, como `pedido.itens[0].nome`. */
  path: string
  value: string
}

/** Valor da resposta que os passos seguintes usam como `<nome>`. */
export interface Kept {
  name: string
  path: string
}

/** Partes de um caminho, ou null quando ele não é válido. */
export function pathParts(path: string): string[] | null {
  const text = path.trim().replace(/^\$\.?/, '')
  if (!/^(?:[^.[\]\s]+|\[\d+\])(?:\.[^.[\]\s]+|\[\d+\])*$/.test(text)) return null
  return text.match(/[^.[\]]+/g)
}

/** Como o valor aparece para a pessoa: texto sem aspas, e listas e objetos em JSON. */
export const asText = (value: unknown): string => (typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value))

/** Valor de um campo da resposta. Lança o motivo quando ela não tem o campo. */
function readField(body: string, path: string): unknown {
  let current: unknown
  try {
    current = JSON.parse(body)
  } catch {
    throw new Error('A resposta não é um JSON válido.')
  }
  for (const part of pathParts(path) ?? []) {
    if (typeof current !== 'object' || current === null || !Object.hasOwn(current, part)) throw new Error(`A resposta não tem o campo ${path}.`)
    current = (current as Record<string, unknown>)[part]
  }
  return current
}

/** Motivo de a resposta não ter o valor esperado, ou null quando ela tem. */
export function checkField(body: string, { path, value }: FieldCheck): string | null {
  let found: string
  try {
    found = asText(readField(body, path))
  } catch (error) {
    return (error as Error).message
  }
  return found === value ? null : `O campo ${path} é "${found.slice(0, 200)}", e o esperado era "${value}".`
}

/** Valor guardado para os passos seguintes. Um valor vazio faria a conferência deles passar sempre. */
export function valueToKeep(body: string, { name, path }: Kept): string {
  const value = readField(body, path)
  if (value === null || value === '') throw new Error(`O campo ${path} veio vazio, e não há o que guardar em <${name}>.`)
  return asText(value)
}

/** JSON com recuo. Qualquer outro texto, inclusive um JSON cortado, volta como veio. */
export function formatBody(body: string): string {
  try {
    const value: unknown = JSON.parse(body)
    return typeof value === 'object' && value !== null ? JSON.stringify(value, null, 2) : body
  } catch {
    return body
  }
}
