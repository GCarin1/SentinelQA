import { withoutSecrets } from '../../shared/data'
import { withoutDocuments } from '../../shared/documents'
import type { Method } from '../../shared/methods'
import { savedNames, toPlaywright, type TestCase } from '../../shared/steps'
import { messageOf } from './bridge'

/** Código Playwright para mostrar na tela, sem senhas e, com o mascaramento ligado, sem documentos. */
export function codeOf(
  source: Parameters<typeof toPlaywright>[0] & Pick<TestCase, 'steps'>,
  methods: Method[],
  names: string[],
  mask: boolean,
): string {
  try {
    const safe = withoutSecrets(source, [...names, ...savedNames(methods)])
    const { test, methods: known, names: documents } = mask ? withoutDocuments(safe, methods) : { test: safe, methods, names: [] }
    return toPlaywright(test, [...names, ...documents], known)
  } catch (error) {
    return `// O código aparece quando os passos estiverem completos: ${messageOf(error)}`
  }
}
