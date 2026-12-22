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
