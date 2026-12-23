import { confirmAction } from './ui/Dialog'

/** O que foi editado e não foi salvo. Só um editor fica aberto por vez. */
type Editing = 'os passos' | 'o teste' | 'o bug'
let dirty: Editing | null = null
export const setUnsaved = (what: Editing | null): void => void (dirty = what)
export const hasUnsaved = (): boolean => dirty !== null

/** Pergunta antes de perder uma edição. Devolve true quando se pode sair. */
export async function canLeave(): Promise<boolean> {
  if (!dirty) return true
  const yes = await confirmAction({
    title: `Sair sem salvar ${dirty}?`,
    text: 'As mudanças feitas nesta edição serão perdidas.',
    action: 'Sair sem salvar',
  })
  if (yes) dirty = null
  return yes
}
