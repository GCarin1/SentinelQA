import { callMethod, expandSteps, type Method } from './methods'
import type { LeafStep, Step } from './steps'

const filled = (value: string | undefined): string | undefined => (value?.trim() ? value : undefined)

/** Confere um teste editado à mão e devolve os passos prontos para salvar, ou diz qual passo tem problema. */
export function checkSteps(steps: Step[], methods: Method[] = []): Step[] {
  const called = steps.map((step, index) => {
    if (step.action !== 'usar') return checkLeaf(step, index)
    try {
      // O método pode ter ganhado ou perdido parâmetros desde que o teste foi salvo.
      return callMethod(methods, step.method, step.values)
    } catch (error) {
      throw new Error(`Passo ${index + 1}: ${(error as Error).message}`)
    }
  })
  const { steps: all } = expandSteps(called, methods)
  if (all[0]?.action !== 'abrir') throw new Error('O primeiro passo precisa abrir um endereço.')
  if (all.length < 2) throw new Error('O teste precisa de ao menos um passo depois de abrir o endereço.')
  return called
}

/** Confere um passo, com o número que ele tem na lista. */
export function checkLeaf(step: LeafStep, index: number): LeafStep {
  const fail = (reason: string) => new Error(`Passo ${index + 1}: ${reason}`)
  switch (step.action) {
    case 'abrir': {
      const url = step.url.trim()
      if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) throw fail('informe um endereço completo, com http ou https.')
      return { ...step, url }
    }
    case 'ver-texto':
    case 'nao-ver-texto':
    case 'ver-url':
    case 'selecionar':
      // Um texto vazio está em qualquer página: a verificação passaria sempre.
      if (!step.value.trim()) throw fail('informe o texto.')
      return step
    case 'requisicao': {
      const url = step.url.trim()
      if (!url || !URL.canParse(url, 'http://base.exemplo')) throw fail('informe o endereço da requisição.')
      if (!Number.isInteger(step.status) || step.status < 100 || step.status > 599) throw fail('o status esperado vai de 100 a 599.')
      const { body, contains, ...rest } = step
      const kept = { body: filled(body), contains: filled(contains) }
      return { ...rest, url, ...(kept.body ? { body: kept.body } : {}), ...(kept.contains ? { contains: kept.contains } : {}) }
    }
    default:
      return step
  }
}
