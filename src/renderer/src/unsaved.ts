import { confirmAction } from './ui/Dialog'

/** Há passos editados e não salvos. Só um editor fica aberto por vez. */
let dirty = false
export const setUnsaved = (on: boolean): void => void (dirty = on)

/** Pergunta antes de perder uma edição. Devolve true quando se pode sair. */
export async function canLeave(): Promise<boolean> {
  if (!dirty) return true
  const yes = await confirmAction({
    title: 'Sair sem salvar os passos?',
    text: 'As mudanças feitas nesta edição serão perdidas.',
    action: 'Sair sem salvar',
  })
  if (yes) dirty = false
  return yes
}
