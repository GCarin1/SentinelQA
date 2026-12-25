import { useEffect } from 'react'
import { confirmAction } from './ui/Dialog'

/** O que foi editado e não foi salvo. Só um editor fica aberto por vez. */
type Editing = 'os passos' | 'o teste' | 'o roteiro' | 'o bug' | 'a especificação' | 'o tema' | 'o dado' | 'o ambiente' | 'a suíte' | 'o estilo dos testes' | 'os limites do agente' | 'o modelo do relato' | 'os campos mascarados' | 'o novo nome' | 'o elemento' | 'as etiquetas' | 'o aprendizado' | 'os limites de gasto'
let dirty: Editing | null = null
/** Formulários abertos ao mesmo tempo, como o nome da tela e um elemento dela. */
const forms: Editing[] = []
export const setUnsaved = (what: Editing | null): void => void (dirty = what)
/** Marca a edição enquanto o formulário estiver na tela. */
export function useUnsaved(what: Editing, changed: boolean): void {
  useEffect(() => {
    if (!changed) return
    forms.push(what)
    return () => void (forms.includes(what) && forms.splice(forms.lastIndexOf(what), 1))
  }, [what, changed])
}
/** Relato ou teste aberto no painel lateral: sobrevive à troca de página, mas não ao fechamento do aplicativo. */
let pending: Editing | null = null
export const setPending = (what: Editing | null): void => void (pending = what)
const current = (): Editing | null => forms.at(-1) ?? dirty
export const hasUnsaved = (): boolean => current() !== null

/** Pergunta antes de perder uma edição, ou só a indicada. Devolve true quando se pode sair. */
export async function canLeave(only?: Editing): Promise<boolean> {
  const what = only ? forms.find((item) => item === only) : current()
  if (!what) return true
  const yes = await confirmAction({
    title: `Sair sem salvar ${what}?`,
    text: 'As mudanças feitas nesta edição serão perdidas.',
    action: 'Sair sem salvar',
  })
  if (yes && only) forms.splice(forms.lastIndexOf(only), 1)
  else if (yes) {
    forms.length = 0
    dirty = null
  }
  return yes
}

let closing = false
/** Pergunta antes de fechar ou reiniciar o aplicativo. */
export async function canClose(): Promise<boolean> {
  const what = current() ?? pending
  if (!what || closing) return true
  closing = await confirmAction({
    title: `Fechar sem salvar ${what}?`,
    text: 'O que não foi salvo será perdido.',
    action: 'Fechar sem salvar',
  })
  return closing
}
// O processo principal recebe o aviso de que a janela não fechou e pede a confirmação.
window.addEventListener('beforeunload', (event) => {
  if (!closing && (current() ?? pending)) event.preventDefault()
})
