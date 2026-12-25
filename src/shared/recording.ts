import { sameElement } from './locators'
import type { Step, Target } from './steps'

/** O que a página conta enquanto o usuário grava um teste. */
export type Recorded =
  | { type: 'clicar' | 'duplo-clique' | 'passar-mouse'; target: Target }
  | { type: 'arrastar'; target: Target; to: Target }
  | { type: 'preencher'; target: Target; value: string; secret: boolean }
  | { type: 'selecionar'; target: Target; value: string }
  /** `opener` é o clique que abriu a janela de escolha do sistema. */
  | { type: 'enviar-arquivo'; target: Target; opener: Target | null; name: string; size: number }
  /** `target` é o campo em que a tecla foi usada, quando há um. */
  | { type: 'tecla'; value: string; target: Target | null }
  /** No aplicativo. `scrolled` diz que a pessoa rolou a tela para chegar ao elemento. */
  | { type: 'tocar' | 'segurar'; target: Target; scrolled: boolean }
  | { type: 'voltar-tela' }
  | { type: 'aviso'; reason: keyof typeof WARNINGS }

export const WARNINGS = {
  arquivo: 'Você escolheu mais de um arquivo, e só o primeiro foi gravado.',
  gerado: 'O arquivo do teste é gerado, com o mesmo nome e tamanho. O conteúdo do seu não é copiado: se o sistema precisa dele, escreva o texto no passo.',
  dialogo: 'Você cancelou uma caixa de confirmação. Na execução, o SentinelQA sempre confirma.',
  elemento: 'Não foi possível identificar esse elemento, e a ação não foi gravada.',
  multipla: 'Listas com mais de uma opção marcada não são gravadas.',
  quadro: 'O que está dentro de um quadro (iframe) não é gravado.',
  fechado: 'Esse componente é fechado (shadow DOM fechado). O clique foi gravado no centro dele: confira se é o lugar certo.',
  ponto: 'Esse toque foi gravado pela posição e pode falhar em outro aparelho.',
  arrasto: 'Esse arrasto não foi gravado: ele não termina em outro elemento da página.',
  mouse: 'Esse item só aparece com o mouse em cima do menu, e isso não é gravado. Na execução ele pode não ser encontrado.',
  lado: 'O arrasto para o lado não é gravado.',
  tecla: 'Essa tecla não é gravada.',
  fora: 'Você está fora do aplicativo. O que acontece na tela inicial do celular não é gravado.',
  teclado: 'O teclado do celular foi fechado. Digite pelo do computador e repita o toque.',
  erro: 'O aplicativo fechou por um erro. O passo gravado antes é o que levou a ele.',
  desligado: 'O celular foi desconectado. Os passos gravados continuam aqui.',
  aba: 'A aba da gravação foi fechada. Os passos gravados continuam aqui.',
  sombra: 'Esse componente é fechado (shadow DOM fechado), e o que foi preenchido nele não foi gravado.',
}

export interface Recording {
  /** Linhas em Gherkin, sem a senha. */
  lines: string[]
  hasCheck: boolean
  /** Ações gravadas, sem contar o endereço de partida. */
  count: number
  /** O que for gravado entra em um teste aberto no construtor. */
  insert: boolean
  where: 'site' | 'aplicativo'
  /** Navegador da pessoa em que a gravação acontece. Ausente no embutido. */
  browser?: string | undefined
  warning: string | null
}

/** O que o clique em "Verificar elemento" encontrou. */
export interface Picked {
  text: string
  target: Target
  /** A pessoa rolou a tela do aplicativo para chegar ao elemento. */
  scrolled?: boolean
}

const same = (step: Step | undefined, target: Target): boolean =>
  step !== undefined && 'target' in step && sameElement(step.target, target)

/** Acrescenta o que aconteceu, juntando o que na prática é um passo só. */
export function addRecorded(steps: Step[], event: Exclude<Recorded, { type: 'aviso' }>): Step[] {
  const last = steps.at(-1)
  switch (event.type) {
    case 'clicar':
    case 'selecionar': {
      const { type: action, ...rest } = event
      return [...steps, { action, ...rest } as Step]
    }
    case 'enviar-arquivo': {
      const { target, opener, name, size } = event
      // Na execução ninguém responderia à janela do sistema.
      const opened = opener && last?.action === 'clicar' && same(last, opener)
      return [...(opened ? steps.slice(0, -1) : steps), { action: 'enviar-arquivo', target, name, size }]
    }
    case 'duplo-clique': {
      // Os dois cliques que o formam já chegaram.
      let end = steps.length
      while (steps.length - end < 2 && steps[end - 1]?.action === 'clicar' && same(steps[end - 1], event.target)) end--
      return [...steps.slice(0, end), { action: 'duplo-clique', target: event.target }]
    }
    case 'passar-mouse':
      return last?.action === 'passar-mouse' && same(last, event.target) ? steps : [...steps, { action: 'passar-mouse', target: event.target }]
    case 'arrastar':
      return [...steps, { action: 'arrastar', target: event.target }, { action: 'soltar', target: event.to }]
    case 'tocar':
    case 'segurar': {
      const { type: action, target, scrolled } = event
      return [...steps, ...(scrolled ? [{ action: 'rolar-ate', target } as Step] : []), { action, target }]
    }
    case 'voltar-tela':
      return [...steps, { action: 'voltar-tela' }]
    case 'preencher': {
      const { target, value, secret } = event
      // Cada letra digitada chega aqui, e o clique que deu foco ao campo já está contido no preenchimento.
      const merge = (last?.action === 'preencher' || last?.action === 'clicar' || last?.action === 'tocar') && same(last, target)
      return [...(merge ? steps.slice(0, -1) : steps), { action: 'preencher', target, value, ...(secret ? { secret } : {}) }]
    }
    case 'tecla': {
      const { target, value } = event
      // A tecla vai para o campo com foco: se nenhum passo anterior o focou, um clique faz isso.
      const focused = !target || same(steps.findLast(({ action }) => action !== 'tecla'), target)
      return [...steps, ...(focused ? [] : [{ action: 'clicar', target } as Step]), { action: 'tecla', value }]
    }
  }
}

const MAX_TEXT = 120

/** Texto curto é a verificação mais clara. Sem texto, basta o elemento estar na tela. */
export function checkFrom({ text, target }: Picked): Step {
  if (!text) return { action: 'ver-elemento', target }
  if (text.length <= MAX_TEXT) return { action: 'ver-texto', value: text }
  const cut = text.slice(0, MAX_TEXT)
  return { action: 'ver-texto', value: cut.slice(0, Math.max(cut.lastIndexOf(' '), 0) || MAX_TEXT) }
}
