import type { Cover } from '../../shared/coverage'
import type { Examples } from '../../shared/data'
import { targetFrom, usualAction, type ScreenElement } from '../../shared/screens'
import type { Step, TestCase } from '../../shared/steps'
import type { TestForm } from '../../shared/types'
import { elementStep, isElementStep } from './StepFields'

/** Teste aberto no construtor. Fica no aplicativo, e não na página: gravar e pegar um elemento levam a pessoa ao Navegador. */
export interface Building {
  id: number | null
  feature: string
  name: string
  folder: string
  tags: string
  covers: Cover[]
  examples: Examples | null
  /** A chave acompanha o passo quando ele muda de lugar. */
  items: { key: number; step: Step }[]
  nextKey: number
  /** Passo aberto. Os novos entram depois dele. */
  open: number | null
  /** Como estava salvo. */
  saved: string
  /** Já abre depurando. */
  debug?: boolean
}

export const stepsOf = ({ items }: Building): Step[] => items.map(({ step }) => step)

export const formOf = (building: Building): TestForm => ({
  id: building.id,
  feature: building.feature,
  name: building.name,
  folder: building.folder,
  tags: [building.tags],
  covers: building.covers,
  steps: stepsOf(building),
  examples: building.examples,
})

export const isDirty = (building: Building): boolean => JSON.stringify(formOf(building)) !== building.saved

const begin = (fields: Omit<Building, 'items' | 'nextKey' | 'open' | 'saved'>, steps: Step[]): Building => {
  const building = { ...fields, items: steps.map((step, key) => ({ key, step })), nextKey: steps.length, open: null, saved: '' }
  return { ...building, saved: JSON.stringify(formOf(building)) }
}

/** `tags` são as etiquetas de todo teste novo, que a pessoa pode tirar. */
export const newTest = (tags: string[] = []): Building =>
  begin({ id: null, feature: '', name: '', folder: '', tags: tags.join(', '), covers: [], examples: null }, [])

export const editTest = ({ id, feature, name, folder = '', tags = [], covers = [], steps, examples = null }: TestCase): Building =>
  begin({ id, feature, name, folder, tags: tags.join(', '), covers, examples }, steps)

/** O teste que acabou de ser salvo, sem sair da edição: as chaves dos passos continuam as mesmas. */
export const resaved = (building: Building, test: TestCase): Building => ({
  ...editTest(test),
  items: test.steps.map((step, index) => ({ key: building.items[index]!.key, step })),
  nextKey: building.nextKey,
  open: building.open,
})

/** Posição em que o próximo passo entra. */
export function placeOf({ items, open }: Building): number {
  const at = items.findIndex(({ key }) => key === open)
  return at < 0 ? items.length : at + 1
}

/** Põe os passos depois do que está aberto e abre o último deles. */
export function insert(building: Building, steps: Step[]): Building {
  if (!steps.length) return building
  const added = steps.map((step, index) => ({ key: building.nextKey + index, step }))
  return {
    ...building,
    items: building.items.toSpliced(placeOf(building), 0, ...added),
    nextKey: building.nextKey + steps.length,
    open: added.at(-1)!.key,
  }
}

/** Um passo aberto que ainda não tem elemento o recebe. Nos outros casos, o elemento vira um passo novo. */
export function insertElement(building: Building, element: ScreenElement): Building {
  const step = elementStep(usualAction(element.kind), targetFrom(element))
  const at = building.items.findIndex(({ key }) => key === building.open)
  const open = building.items[at]
  if (!open || !isElementStep(open.step) || open.step.target.selectors.length) return insert(building, [step])
  return { ...building, items: building.items.with(at, { ...open, step }) }
}
