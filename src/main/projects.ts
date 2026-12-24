import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { checkEnvironments, origin as siteOrigin } from '../shared/environments'
import { loginFlows, suggestLogin, withOptions, type ItemKind, type ProjectContent, type ProjectLogin } from '../shared/project'
import type { NewProject, ProjectDefaults, ProjectItem, ProjectView } from '../shared/types'
import type { OpenProject } from './project'
import { ProjectFolder, type SecretValues } from './project-files'
import type { Store } from './store'

const RECENT = 8

/** Abre, cria e fecha o projeto, e avisa quando a pasta muda. */
export class Projects {
  constructor(
    private store: Store,
    private options: {
      /** Valores secretos de um projeto, no cofre do sistema. */
      secrets: (project: string) => SecretValues
      copies: string
      /** O que impede trocar de projeto agora, ou null. */
      busy: () => string | null
      onChange: (view: ProjectView | null) => void
      onProblem: (message: string) => void
    },
  ) {}

  /** Volta ao projeto que estava aberto. Devolve o motivo quando ele não abre. */
  start(): string | null {
    const { project, reopenProject } = this.store.settings()
    if (!project) return null
    if (!reopenProject) {
      this.store.saveSettings({ project: '' })
      return null
    }
    try {
      this.attach(this.folder(project))
      return null
    } catch (error) {
      this.store.saveSettings({ project: '' })
      return `O projeto em ${project} não abriu, e o aplicativo mostra os testes deste computador. ${error instanceof Error ? error.message : ''}`.trim()
    }
  }

  get view(): ProjectView | null {
    const { project } = this.store
    if (!project) return null
    const { content, damaged, edited } = project.state
    const item = (kind: ItemKind, id: string, name: string): ProjectItem => ({
      kind,
      id,
      name,
      test: kind === 'teste' ? (project.tests().find((test) => project.uidOf(test.id) === id)?.id ?? null) : null,
    })
    return {
      id: content.id,
      name: content.name,
      dir: project.folder.dir,
      login: content.login?.method ?? null,
      logins: loginFlows(content.tests, content.methods),
      damaged,
      edited: edited.map((file) => ({ ...file, ...item(file.kind, file.id, file.name) })),
      manual: [
        ...content.tests.flatMap(({ manual, uid, name }) => (manual ? [item('teste', uid, name)] : [])),
        ...content.screens.flatMap(({ manual, id, name }) => (manual ? [item('tela', id, name)] : [])),
        ...content.methods.flatMap(({ manual, uid, name }) => (manual ? [item('fluxo', uid, name)] : [])),
      ],
    }
  }

  defaults(documents: string): ProjectDefaults {
    return this.store.local(() => {
      const [tests, methods, { environments }] = [this.store.tests(), this.store.methods(), this.store.settings()]
      return {
        parent: join(documents, 'SentinelQA'),
        site: environments[0]?.site ?? '',
        tests: tests.length,
        logins: loginFlows(tests, methods),
        login: suggestLogin(tests, methods)?.method ?? null,
      }
    })
  }

  create({ name, dir, site, copy, login, workflow }: NewProject): ProjectView {
    this.free()
    const label = name.replace(/\s+/g, ' ').trim().slice(0, 80)
    if (!label) throw new Error('Dê um nome ao projeto.')
    if (!isAbsolute(dir)) throw new Error('Escolha a pasta em que o projeto será criado.')
    const id = randomUUID()
    const content = this.store.local((): ProjectContent => {
      const { environments, data, suites, testStyle, goals } = this.store.settings()
      const base: ProjectContent = {
        id,
        name: label,
        tests: [],
        screens: [],
        methods: [],
        suites: [],
        environments: [],
        data: [],
        login: null,
      }
      const known = copy ? environments : []
      const own = site.trim() ? checkEnvironments([{ name: 'Principal', site: siteOrigin(site, 'Endereço do sistema'), api: '' }])[0]! : null
      const main =
        known.find((item) => item.site === own?.site) ??
        (own && { ...own, name: known.some((item) => item.name === own.name) ? new URL(own.site).host : own.name })
      // O primeiro ambiente é o que o projeto usa quando ninguém escolhe outro.
      const ordered = main ? [main, ...known.filter((item) => item !== main)] : known
      if (!copy) return { ...base, environments: ordered }
      const tests = this.store.tests().map(({ id: _id, lastRun: _lastRun, ...test }) => ({ ...test, uid: randomUUID() }))
      const methods = this.store.methods().map((method) => ({ ...method, uid: randomUUID() }))
      const chosen = login === null ? null : methods.filter((method) => method.name === login)
      return withOptions({
        ...base,
        tests,
        methods,
        screens: this.store.siteScreens(),
        suites,
        environments: ordered,
        data,
        login: chosen?.length ? this.loginFor(login!, tests, chosen) : null,
      }, { testStyle, goals })
    })
    const target = resolve(dir)
    ProjectFolder.create(target, content, { secrets: this.options.secrets(id), copies: this.options.copies, workflow })
    return this.open(target)
  }

  open(dir: string): ProjectView {
    this.free()
    const folder = this.folder(dir)
    const chosen = this.store.settings().environment
    const project = this.attach(folder)
    const { environments, name } = project.content
    // Quem criou o projeto a partir dos próprios testes continua no ambiente em que estava.
    if (!this.store.settings().environment && environments.some((item) => item.name === chosen))
      this.store.saveSettings({ environment: chosen })
    const others = this.store.settings().projects.filter((item) => item.dir !== folder.dir)
    this.store.saveSettings({ project: folder.dir, projects: [{ name, dir: folder.dir }, ...others].slice(0, RECENT) })
    this.options.onChange(this.view)
    return this.view!
  }

  close(): void {
    this.free()
    this.store.closeProject()
    this.store.saveSettings({ project: '' })
    this.options.onChange(null)
  }

  /** Lê a pasta de novo quando algo mudou nela. */
  refresh(): void {
    const { project } = this.store
    if (!project) return
    try {
      if (project.refresh()) this.options.onChange(this.view)
    } catch (error) {
      this.options.onProblem(
        `A pasta do projeto não pôde ser lida, e a lista mostra o que havia antes. ${error instanceof Error ? error.message : ''}`.trim(),
      )
    }
  }

  setLogin(method: string | null): void {
    const project = this.current()
    const { tests, methods } = project.content
    const login =
      method === null
        ? null
        : this.loginFor(
            method,
            tests,
            methods.filter(({ name }) => name === method),
          )
    this.store.transaction(() => project.change((content) => ({ ...content, login })))
    this.options.onChange(this.view)
  }

  keepCode(kind: ItemKind, id: string): void {
    this.current().keepCode(kind, id)
    this.options.onChange(this.view)
  }

  regenerate(kind: ItemKind, id: string): string {
    const copy = this.current().regenerate(kind, id)
    this.options.onChange(this.view)
    return copy
  }

  /** Os valores vêm do primeiro teste que usa o fluxo. */
  private loginFor(name: string, tests: Parameters<typeof suggestLogin>[0], methods: Parameters<typeof suggestLogin>[1]): ProjectLogin {
    const used = suggestLogin(tests, methods)
    if (used) return used
    throw new Error(`Nenhum teste entra no sistema pelo fluxo ${name}. Use o fluxo em um teste primeiro.`)
  }

  private current(): OpenProject {
    if (!this.store.project) throw new Error('Nenhum projeto aberto.')
    return this.store.project
  }

  private folder(dir: string): ProjectFolder {
    const path = resolve(dir)
    if (!existsSync(path)) throw new Error('A pasta não existe mais.')
    if (!ProjectFolder.isProject(path))
      throw new Error('Esta pasta não é um projeto do SentinelQA. Escolha a pasta que tem .sentinelqa dentro.')
    const plain = new ProjectFolder(path, { secrets: { get: () => '', set: () => {} }, copies: this.options.copies })
    plain.recover()
    // A identidade está no arquivo, e os valores secretos são guardados por ela.
    const { id } = plain.read().content
    return new ProjectFolder(path, { secrets: this.options.secrets(id), copies: this.options.copies })
  }

  private attach(folder: ProjectFolder): OpenProject {
    try {
      // O código gerado por uma versão anterior passa a ser o desta. O que a pessoa alterou à mão continua como está.
      folder.rebuild(new Set())
    } catch {
      // Uma pasta que só pode ser lida, ou com um arquivo danificado, abre assim mesmo.
    }
    const project = this.store.openProject(folder)
    project.watch(() => this.refresh())
    return project
  }

  private free(): void {
    const reason = this.options.busy()
    if (reason) throw new Error(reason)
  }
}
