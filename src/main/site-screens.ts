import { randomUUID } from 'node:crypto'
import { adopt, checkScreen, elementUses, freeName, linkConfirmed, relink, type ElementUse, type ScreenProposal, type SiteScreen } from '../shared/screens'
import { isAppStep, type Step } from '../shared/steps'
import type { Store } from './store'

/** Guarda as telas e mantém os testes e fluxos iguais a elas. */
export class SiteScreens {
  constructor(
    private store: Store,
    /** Há testes em execução, e mudar os passos deles trocaria o que o resultado mostra. */
    private busy: () => boolean = () => false,
  ) {}

  /** Passos de um teste novo, já apontando para os elementos guardados. */
  adopt<S extends Step>(steps: S[], start = ''): S[] {
    // Os elementos de um aplicativo não ficam em telas de site.
    if (steps.some(isAppStep)) return steps
    return adopt(steps, this.store.siteScreens(), this.store.methods(), start)
  }

  relink<S extends Step>(steps: S[]): S[] {
    return relink(steps, this.store.siteScreens())
  }

  /** Salva a tela e leva a mudança a tudo que usa os elementos dela. */
  save(screen: SiteScreen, confirmed = false): SiteScreen[] {
    this.free()
    const all = this.store.siteScreens()
    const before = all.find(({ id }) => id === screen.id)
    const next = checkScreen(
      { ...screen, id: before?.id ?? randomUUID(), elements: screen.elements.map((element) => ({ ...element, id: element.id || randomUUID() })) },
      all.filter((item) => item !== before),
    )
    const kept = new Set(next.elements.map(({ id }) => id))
    if (!confirmed) this.checkUnused((before?.elements ?? []).filter(({ id }) => !kept.has(id)).map(({ id }) => id))
    this.apply(() => this.store.saveSiteScreen(next))
    return this.store.siteScreens()
  }

  delete(id: string, confirmed = false): SiteScreen[] {
    this.free()
    const screen = this.store.siteScreens().find((item) => item.id === id)
    if (!confirmed) this.checkUnused(screen?.elements.map((element) => element.id) ?? [])
    this.apply(() => this.store.deleteSiteScreen(id))
    return this.store.siteScreens()
  }

  /** Cria só o que a pessoa confirmou e aponta os testes para lá. O que cada teste faz continua igual. */
  confirm(proposals: ScreenProposal[]): { screens: SiteScreen[]; changed: number } {
    this.free()
    const saved = this.store.siteScreens()
    const confirmed: SiteScreen[] = []
    let changed = 0
    this.store.transaction(() => {
      for (const { screen: id, name, url, elements } of proposals) {
        if (!elements.length) continue
        const known = saved.find((screen) => screen.id === id)
        const chosen = elements.map(({ id: element, name: label, kind, selectors }) => known?.elements.find((item) => item.id === element) ?? { id: randomUUID(), name: label, kind, selectors, status: null, checkedAt: null })
        const fresh = chosen.filter((element) => !known?.elements.includes(element))
        const others = [...saved.filter((item) => item !== known), ...confirmed]
        const screen = checkScreen(
          known ? { ...known, elements: [...known.elements, ...fresh] } : { id: randomUUID(), name: freeName(name.trim(), others.map((item) => item.name)), url, elements: chosen },
          others.filter((item) => item.id !== known?.id),
        )
        this.store.saveSiteScreen(screen)
        const ids = new Set(chosen.map((element) => element.id))
        confirmed.push({ ...screen, elements: screen.elements.filter((element) => ids.has(element.id)) })
      }
      const linked = linkConfirmed(this.store.tests(), this.store.methods(), confirmed)
      for (const method of this.store.methods()) {
        const steps = linked.methods.get(method.name)
        if (steps) this.store.updateMethod(method.name, { ...method, steps })
      }
      for (const test of this.store.tests()) {
        const steps = linked.tests.get(test.id)
        // O caminho até o elemento é o mesmo, e o último resultado continua valendo.
        if (steps) this.store.rewriteSteps({ ...test, steps })
      }
      changed = linked.tests.size
    })
    return { screens: this.store.siteScreens(), changed }
  }

  /** Guarda o resultado da conferência no site, sem tocar nos testes. */
  checked(id: string, statuses: SiteScreen['elements'][number]['status'][]): SiteScreen[] {
    const screen = this.store.siteScreens().find((item) => item.id === id)
    if (!screen) throw new Error('Esta tela não existe mais.')
    const checkedAt = new Date().toISOString()
    this.store.saveSiteScreen({ ...screen, elements: screen.elements.map((element, index) => ({ ...element, status: statuses[index] ?? null, checkedAt })) })
    return this.store.siteScreens()
  }

  private apply(change: () => void): void {
    const outdated: number[] = []
    this.store.transaction(() => {
      change()
      const screens = this.store.siteScreens()
      const moved = new Set<string>()
      for (const method of this.store.methods()) {
        const steps = relink(method.steps, screens)
        if (steps.every((step, index) => step === method.steps[index])) continue
        this.store.updateMethod(method.name, { ...method, steps })
        if (otherWay(method.steps, steps)) moved.add(method.name)
      }
      for (const test of this.store.tests()) {
        const steps = relink(test.steps, screens)
        if (steps.some((step, index) => step !== test.steps[index])) this.store.rewriteSteps({ ...test, steps })
        if (otherWay(test.steps, steps) || steps.some((step) => step.action === 'usar' && moved.has(step.method))) outdated.push(test.id)
      }
    })
    // O último resultado era do jeito anterior de achar o elemento.
    for (const id of outdated) this.store.updateTest(id, { lastRun: null })
  }

  private checkUnused(ids: string[]): void {
    const uses = elementUses(this.store.tests(), this.store.methods())
    const found = ids.flatMap((id) => uses.get(id) ?? [])
    if (!found.length) return
    throw new Error(`Em uso por ${describeUse({ tests: found.flatMap((use) => use.tests), methods: found.flatMap((use) => use.methods) })}. Confirme antes de excluir.`)
  }

  private free(): void {
    if (this.busy()) throw new Error('Há testes em execução. Espere terminarem para mudar as telas.')
  }
}

const otherWay = (before: Step[], after: Step[]): boolean =>
  after.some((step, index) => {
    const old = before[index]!
    return 'target' in step && 'target' in old && JSON.stringify(step.target.selectors) !== JSON.stringify(old.target.selectors)
  })

const describeUse = ({ tests, methods }: ElementUse): string =>
  [...new Set([...tests.map(({ id, name }) => `teste ${id} (${name})`), ...methods.map((name) => `fluxo ${name}`)])].slice(0, 5).join(', ')
