import type { Bug, BugImage, BugItem } from './types'

/** Capturas do bug inteiro. As dos itens dizem de qual são, contando o próprio bug como o primeiro. */
export const allImages = ({ images, items }: Pick<Bug, 'images' | 'items'>): BugImage[] => [
  ...images,
  ...items.flatMap((item, index) => item.images.map(({ name, label }) => ({ name, label: `Item ${index + 2}: ${label}` }))),
]

/** Relatos do bug, do principal ao último item. */
export const reportsOf = (bug: Bug): (Bug | BugItem)[] => [bug, ...bug.items]

const PREFIX = /^item(\d+)-/
/** Nome que a captura tinha antes de entrar em outro bug. */
export const ownName = (name: string): string => name.replace(PREFIX, '')
/** Capturas de relatos diferentes têm o mesmo nome: cada item ganha um número que não se repete no bug. */
export const itemName = (group: number, name: string): string => `item${group}-${ownName(name)}`
export const nextGroup = (items: readonly BugItem[]): number =>
  Math.max(1, ...items.flatMap(({ images }) => images.map(({ name }) => Number(PREFIX.exec(name)?.[1] ?? 1)))) + 1

/** O relato dono de uma captura, e o nome que ela tem nele. */
export function ownerOf(bug: Bug, name: string): { report: Bug | BugItem; name: string } | null {
  const report = reportsOf(bug).find(({ images }) => images.some((image) => image.name === name))
  return report ? { report, name: ownName(name) } : null
}

export interface Copy {
  bug: number
  name: string
  to: string
}

/** O principal com os relatos dos outros, e as capturas a copiar para a pasta dele. */
export function joinBugs(main: Bug, others: readonly Bug[]): { items: BugItem[]; links: Bug['links']; copies: Copy[] } {
  const copies: Copy[] = []
  let group = nextGroup(main.items)
  const joined = others.flatMap((bug) => {
    const theirs = new Set(bug.items.flatMap(({ links }) => links))
    const { title, description, severity, status, origin, missing, evidence, images, createdAt } = bug
    const own: BugItem = { title, description, severity, status, origin, ...(missing?.length && { missing }), evidence, images, createdAt, links: bug.links.map(({ url }) => url).filter((url) => !theirs.has(url)) }
    return [own, ...bug.items].map((item) => {
      const number = group++
      return {
        ...item,
        images: item.images.map(({ name, label }) => {
          const to = itemName(number, name)
          copies.push({ bug: bug.id, name, to })
          return { name: to, label }
        }),
      }
    })
  })
  return { items: [...main.items, ...joined], links: [...main.links, ...others.flatMap(({ links }) => links)], copies }
}

/** O item que sai do bug, e o que fica. */
export function takeItem(bug: Bug, index: number): { item: BugItem; items: BugItem[]; links: Bug['links']; own: Bug['links'] } {
  const item = bug.items[index]
  if (!item) throw new Error('Este item não está mais no bug.')
  const mine = ({ url }: Bug['links'][number]) => item.links.includes(url)
  return { item, items: bug.items.toSpliced(index, 1), links: bug.links.filter((link) => !mine(link)), own: bug.links.filter(mine) }
}

/** Sugestão de principal: o mais grave e, entre iguais, o mais antigo. */
export const suggestedMain = (bugs: readonly Bug[], severities: readonly string[]): Bug =>
  bugs.toSorted((a, b) => severities.indexOf(b.severity) - severities.indexOf(a.severity) || a.id - b.id)[0]!
