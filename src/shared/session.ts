import type { Step } from './steps'

/** Como o navegador começa um teste. Vazio decide pelo que o teste faz. */
export type TestSession = '' | 'limpa' | 'atual'

export const SESSION_LABEL: Record<TestSession, string> = {
  '': 'Automática',
  limpa: 'Sempre limpa',
  atual: 'A que está aberta',
}

/**
 * Quem já entrou no sistema não vê mais a tela de login, então um teste que faz login começa em sessão limpa.
 * Trocar a senha pede mais de um campo de senha e só acontece dentro do sistema.
 */
export function startsClean(session: TestSession, steps: Step[]): boolean {
  if (session) return session === 'limpa'
  const secrets = steps.flatMap((step) => (step.action === 'preencher' && step.secret ? [step.target.selectors[0]] : []))
  return new Set(secrets).size === 1
}
