/** Campo da resposta que um teste de API confere. */
export interface FieldCheck {
  /** Caminho no JSON, como `pedido.itens[0].nome`. */
  path: string
  value: string
}

/** Partes de um caminho, ou null quando ele não é válido. */
export function pathParts(path: string): string[] | null {
  const text = path.trim().replace(/^\$\.?/, '')
  if (!/^(?:[^.[\]\s]+|\[\d+\])(?:\.[^.[\]\s]+|\[\d+\])*$/.test(text)) return null
  return text.match(/[^.[\]]+/g)
}

/** Como o valor aparece para a pessoa: texto sem aspas, e listas e objetos em JSON. */
export const asText = (value: unknown): string => (typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value))

/** Motivo de a resposta não ter o valor esperado, ou null quando ela tem. */
export function checkField(body: string, { path, value }: FieldCheck): string | null {
  let current: unknown
  try {
    current = JSON.parse(body)
  } catch {
    return 'A resposta não é um JSON válido.'
  }
  for (const part of pathParts(path) ?? []) {
    if (typeof current !== 'object' || current === null || !Object.hasOwn(current, part)) return `A resposta não tem o campo ${path}.`
    current = (current as Record<string, unknown>)[part]
  }
  const found = asText(current)
  return found === value ? null : `O campo ${path} é "${found.slice(0, 200)}", e o esperado era "${value}".`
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
