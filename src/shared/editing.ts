import type { Step } from './steps'

const filled = (value: string | undefined): string | undefined => (value?.trim() ? value : undefined)

/** Confere um teste editado à mão e devolve os passos prontos para salvar, ou diz qual passo tem problema. */
export function checkSteps(steps: Step[]): Step[] {
  if (steps[0]?.action !== 'abrir') throw new Error('O primeiro passo precisa abrir um endereço.')
  if (steps.length < 2) throw new Error('O teste precisa de ao menos um passo depois de abrir o endereço.')
  return steps.map((step, index) => {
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
  })
}
