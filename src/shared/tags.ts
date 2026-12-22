import type { TestCase } from './steps'

/** Etiquetas como o Gherkin aceita: sem arroba, sem espaço e sem repetir. */
export function parseTags(text: string): string[] {
  const seen = new Set<string>()
  return text
    .split(/[,;\s]+/)
    .map((tag) => tag.replace(/[^\p{L}\p{N}_-]/gu, '').toLowerCase())
    .filter((tag) => tag && !seen.has(tag) && seen.add(tag))
}

export const tagsOf = (tests: Pick<TestCase, 'tags'>[]): string[] =>
  [...new Set(tests.flatMap(({ tags }) => tags ?? []))].sort((a, b) => a.localeCompare(b, 'pt-BR'))

/** Grupo de testes: uma funcionalidade, ou uma etiqueta escrita como `@fumaça`. Vazio são todos. */
export const inGroup = ({ feature, tags }: Pick<TestCase, 'feature' | 'tags'>, group: string): boolean =>
  !group || (group.startsWith('@') ? (tags ?? []).includes(group.slice(1)) : feature === group)

/** Pasta de testes, com subpastas separadas por barra. */
export const parseFolder = (text: string): string =>
  text
    .split(/[/\\]/)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('/')

/** Pastas em uso, com as que só têm subpastas. */
export function foldersOf(tests: Pick<TestCase, 'folder'>[]): string[] {
  const all = tests.flatMap(({ folder }) => {
    const parts = folder ? folder.split('/') : []
    return parts.map((_, index) => parts.slice(0, index + 1).join('/'))
  })
  return [...new Set(all)].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

export const inFolder = ({ folder = '' }: Pick<TestCase, 'folder'>, name: string): boolean => folder === name || folder.startsWith(`${name}/`)
