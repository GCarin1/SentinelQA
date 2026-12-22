/** Divergência entre um documento e a tela, que só uma pessoa pode resolver. */
export interface Doubt {
  id: number
  title: string
  /** Título do documento, ou vazio quando a IA não disse. */
  document: string
  /** O que o documento diz. */
  expected: string
  /** O que a tela mostra. */
  actual: string
  pageUrl: string
  /** Null enquanto está aberta. */
  answer: string | null
  createdAt: string
}

export type DoubtText = Pick<Doubt, 'title' | 'document' | 'expected' | 'actual'>

/** Texto para mandar a quem conhece a regra. */
export const doubtsToMarkdown = (doubts: Doubt[]): string =>
  doubts
    .map(({ title, document, expected, actual, pageUrl, answer }) =>
      [`### ${title}`, '', `- Documento${document ? ` (${document})` : ''}: ${expected}`, `- Tela${pageUrl ? ` (${pageUrl})` : ''}: ${actual}`, ...(answer ? [`- Resposta: ${answer}`] : [])].join('\n'),
    )
    .join('\n\n')

/** Respostas do usuário, para o agente não perguntar de novo. */
export const answersAsKnowledge = (doubts: Doubt[]): string =>
  doubts.filter(({ answer }) => answer).map(({ title, expected, actual, answer }) => `- ${title}. Documento: ${expected} Tela: ${actual} Resposta do usuário: ${answer}`).join('\n')
