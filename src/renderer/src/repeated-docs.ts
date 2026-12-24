import type { KnowledgeDoc } from '../../shared/knowledge'
import { sentinel } from './bridge'
import { confirmAction } from './ui/Dialog'

/**
 * Depois de importar: um documento com o nome de outro pode ser a versão nova dele. Com as duas guardadas, valem regras
 * antigas e novas ao mesmo tempo. Trocar mantém o documento, e as ligações com os testes continuam conferidas contra o texto novo.
 */
export async function replaceRepeated(before: KnowledgeDoc[], after: KnowledgeDoc[]): Promise<{ docs: KnowledgeDoc[]; imported: number[] }> {
  let docs = after
  const imported: number[] = []
  for (const added of after.filter(({ id }) => !before.some((old) => old.id === id))) {
    const old = docs.findLast(({ id, title }) => id !== added.id && title === added.title)
    const same = old?.content === added.content
    if (
      old &&
      (same ||
        (await confirmAction({
          title: `Trocar ${added.title}?`,
          text: 'Já existe um documento com este nome. Se este é a versão nova, troque: com os dois guardados, as regras antigas continuam valendo.',
          action: 'Trocar pelo novo',
          cancel: 'Manter os dois',
          safe: true,
        })))
    ) {
      if (!same) await sentinel.saveKnowledge({ ...old, content: added.content })
      docs = await sentinel.deleteKnowledge(added.id)
      imported.push(old.id)
    } else imported.push(added.id)
  }
  return { docs, imported }
}
