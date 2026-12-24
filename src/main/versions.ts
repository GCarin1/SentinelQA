import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { compareContents, keyOf, needsOf, OPTIONS_ID, OPTIONS_NAME, type ItemChange } from '../shared/changes'
import type { ItemKind, ProjectContent } from '../shared/project'
import { secretValues } from '../shared/data'
import type { Step, TestCase } from '../shared/steps'
import {
  branchTree,
  githubOf,
  pullRequestUrl,
  secretFile,
  secretIn,
  type BranchView,
  type Change,
  type Choice,
  type Commit,
  type Discarded,
  type Joining,
  type PublishPreview,
  type RemoteView,
  type TestLineage,
  type VersionsView,
} from '../shared/versions'
import { findGit, Git, GitError, withoutCredentials } from './git'
import type { OpenProject } from './project'
import { DIRS, OPTIONS_FILE, outputs, PLACE, ProjectFolder, ROOT_FILE, signatureOf, tableFile, type Parsed } from './project-files'
import { ProjectMerge } from './versions-merge'

const PROJECT_DIRS = ['.sentinelqa', 'data', 'tests', 'features', 'pages', 'flows', 'core']
/** Arquivos que o aplicativo mantém e que não são de um item só. */
const BASE =
  /^(core\/|package(-lock)?\.json$|playwright\.config\.ts$|tsconfig\.json$|\.gitignore$|\.gitattributes$|README\.md$|\.env\.example$|tests\/entrar\.setup\.ts$|data\/[^/]+\.ts$|pages\/navegador\.ts$|\.github\/workflows\/)/
const DAYS = 24 * 60 * 60 * 1000
const KEPT_DAYS = 30
const REMOTE = 'origin'
/** Marca uma junção começada aqui, para desfazer se o aplicativo fechar no meio. */
const MARK = 'sentinelqa-juncao'
const NOTHING: Parsed = {
  state: {
    content: { id: '', name: '', tests: [], screens: [], methods: [], suites: [], environments: [], data: [], login: null },
    damaged: [],
    edited: [],
  },
  places: new Map(),
  broken: new Set(),
}

const LOG = '--format=%H%x00%an%x00%ae%x00%aI%x00%s%x1e'

interface Entry {
  file: string
  /** Fora do controle de versão. */
  untracked: boolean
  /** Tudo o que mudou nele já está preparado. */
  staged: boolean
}
interface Working {
  changes: Change[]
  files: Map<string, string[]>
  /** Código que mudou só para acompanhar outros itens. */
  derived: string[]
  entries: Entry[]
}
interface Pending {
  from: string
  mine: string
  theirs: string
  merge: ProjectMerge
  /** Arquivos fora do projeto que os dois lados mudaram. */
  others: string[]
  view: Joining
}

/** Versões do projeto aberto, com o Git da pessoa. Nada é enviado, apagado ou reescrito sem uma ação dela. */
/** Um passo de um arquivo do projeto traz uma senha, e não o nome de um dado. */
function hasTypedSecret(text: string): boolean {
  try {
    const { passos } = JSON.parse(text) as { passos: Step[] }
    return passos.some((step) => secretValues(step).some((value) => value.replace(/<[^<>]+>/g, '').trim()))
  } catch {
    // Um arquivo danificado não tem passos que se possam ler.
    return false
  }
}

export class Versions {
  view: VersionsView | null = null
  private git: Git | null = null
  private contents = new Map<string, Promise<{ parsed: Parsed; files: Map<string, string> }>>()
  private queue: Promise<unknown> = Promise.resolve()
  private pending: Pending | null = null
  private working: string | null = null
  /** A versão mais nova que se conhece de cada branch, neste computador ou no repositório. */
  private tips = new Map<string, string>()
  private checked: { at: string | null; problem: string | null; tried: number } = { at: null, problem: null, tried: 0 }

  constructor(
    private options: {
      project: () => OpenProject | null
      /** Pasta das cópias do que foi descartado. */
      copies: string
      /** O que impede mudar a pasta agora, ou null. */
      busy: () => string | null
      /** Lê a pasta do projeto de novo. */
      reload: () => void
      onChange: (view: VersionsView | null) => void
      ruleName?: (doc: string, rule: string) => string
    },
  ) {}

  // ---- Leitura ----

  /** Lê o estado de novo e avisa a interface. */
  async refresh(): Promise<VersionsView | null> {
    return this.turn(async () => this.update())
  }

  private async update(): Promise<VersionsView | null> {
    this.view = await this.look()
    this.options.onChange(this.view)
    return this.view
  }

  private async look(): Promise<VersionsView | null> {
    const project = this.options.project()
    if (!project) {
      this.git = null
      this.pending = null
      return null
    }
    const { dir } = project.folder
    const base: VersionsView = {
      state: 'pronto',
      reason: '',
      branch: null,
      parent: null,
      sure: false,
      target: null,
      changes: 0,
      ahead: 0,
      behind: 0,
      remote: null,
      published: false,
      checkedAt: this.checked.at,
      problem: this.checked.problem,
      author: null,
      notes: [],
      working: this.working,
      joining: null,
    }
    const path = findGit()
    if (!path) return { ...base, state: 'sem-git', reason: 'O Git guarda as versões. Os testes continuam funcionando sem ele.' }
    if (this.git?.path !== path || this.git.dir !== dir) {
      this.git = new Git(path, dir)
      this.contents.clear()
      this.pending = null
      this.checked = { at: null, problem: null, tried: 0 }
      Object.assign(base, { checkedAt: null, problem: null })
    }
    const git = this.git
    const outdated = await git.outdated()
    if (outdated) return { ...base, state: 'sem-git', reason: outdated }
    let top: string
    try {
      top = await git.run(['rev-parse', '--show-toplevel'])
    } catch (error) {
      if (error instanceof GitError && /not a git repository/i.test(error.detail)) return { ...base, state: 'sem-repositorio' }
      return { ...base, state: 'fora', reason: error instanceof Error ? error.message : String(error) }
    }
    if (realpathSync(top) !== realpathSync(dir))
      return {
        ...base,
        state: 'fora',
        reason: `O projeto está dentro de outro repositório, em ${top}. Nesse caso, use o Git por fora do SentinelQA.`,
      }

    const danger = await git.runsPrograms()
    if (danger) return { ...base, state: 'fora', reason: hostile(danger) }

    const interrupted = await this.recover()
    const [name, author, email, operation, remotes] = await Promise.all([
      git.ask(['symbolic-ref', '--quiet', '--short', 'HEAD']),
      git.ask(['config', 'user.name']),
      git.ask(['config', 'user.email']),
      this.operation(),
      this.remote(),
    ])
    const view = {
      ...base,
      branch: name,
      remote: remotes.remote,
      author: author && email ? { name: author, email } : null,
      notes: [
        ...this.notes(dir),
        ...(remotes.extra.length
          ? [`O repositório tem mais de um destino. O SentinelQA usa só ${REMOTE}, e não ${remotes.extra.join(', ')}.`]
          : []),
      ],
    }
    if (interrupted === 'desfeita')
      view.notes.push(
        'Uma junção não terminou, e o projeto voltou ao que era antes dela. O que havia de diferente na pasta está em Descartadas.',
      )
    if (interrupted === 'presa')
      return {
        ...view,
        state: 'ocupado',
        reason: 'Uma junção não terminou e ainda não pôde ser desfeita. Feche outros programas que usam a pasta do projeto e verifique de novo.',
      }
    if (operation)
      return {
        ...view,
        state: 'ocupado',
        reason: `Há ${operation} em andamento neste repositório, começado fora do SentinelQA. Termine ou cancele por lá para continuar aqui.`,
      }
    if (!name)
      return {
        ...view,
        state: 'ocupado',
        changes: (await this.changed()).changes.length,
        reason: 'O repositório está em uma versão antiga, fora de uma branch. Escolha uma branch para continuar.',
      }
    const { ahead, behind, published } = await this.distance(name)
    const own = (await this.branchList()).find((item) => item.current)
    if (this.pending && (await git.ask(['rev-parse', 'HEAD'])) !== this.pending.mine) this.pending = null
    return {
      ...view,
      parent: own?.parent ?? null,
      sure: own?.sure ?? false,
      target: own?.target ?? null,
      changes: (await this.changed()).changes.length,
      ahead,
      behind,
      published,
      joining: this.pending?.view ?? null,
    }
  }

  private notes(dir: string): string[] {
    const attributes = join(dir, '.gitattributes')
    return [
      ...(existsSync(join(dir, '.gitmodules')) ? ['O repositório tem submódulos. O SentinelQA não mexe neles.'] : []),
      ...(existsSync(attributes) && readFileSync(attributes, 'utf8').includes('filter=lfs')
        ? ['O repositório usa Git LFS. O SentinelQA não mexe nesses arquivos.']
        : []),
    ]
  }

  private async operation(): Promise<string | null> {
    const names: [string, string][] = [
      ['MERGE_HEAD', 'uma junção'],
      ['rebase-merge', 'um rebase'],
      ['rebase-apply', 'um rebase'],
      ['CHERRY_PICK_HEAD', 'um cherry-pick'],
      ['REVERT_HEAD', 'um revert'],
      ['BISECT_LOG', 'um bisect'],
    ]
    for (const [file, text] of names) if (existsSync(await this.inside(file))) return text
    return null
  }

  /** Caminho de um arquivo interno do Git. */
  private async inside(name: string): Promise<string> {
    const path = await this.ready().run(['rev-parse', '--git-path', name])
    return isAbsolute(path) ? path : join(this.ready().dir, path)
  }

  private async remote(): Promise<{ remote: RemoteView | null; extra: string[] }> {
    const git = this.ready()
    const names = ((await git.ask(['remote'])) ?? '').split('\n').filter(Boolean)
    const raw = names.includes(REMOTE) ? await git.ask(['remote', 'get-url', REMOTE]) : null
    const url = raw === null ? null : withoutCredentials(raw)
    return { remote: url === null ? null : { url, github: githubOf(url) }, extra: names.filter((name) => name !== REMOTE) }
  }

  private async head(): Promise<string | null> {
    return this.ready().ask(['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'])
  }

  private async distance(branch: string): Promise<{ ahead: number; behind: number; published: boolean }> {
    const git = this.ready()
    if (!(await this.head())) return { ahead: 0, behind: 0, published: false }
    const upstream = `refs/remotes/${REMOTE}/${branch}`
    if (!(await git.ask(['rev-parse', '--verify', '--quiet', upstream]))) {
      const ahead = Number(await git.run(['rev-list', '--count', 'HEAD', '--not', `--remotes=${REMOTE}`]))
      return { ahead, behind: 0, published: false }
    }
    const [ahead = 0, behind = 0] = (await git.run(['rev-list', '--left-right', '--count', `HEAD...${upstream}`])).split('\t').map(Number)
    return { ahead, behind, published: true }
  }

  /** O projeto como estava em uma versão. As versões não mudam, e o que foi lido serve de novo. */
  private at(sha: string | null): Promise<{ parsed: Parsed; files: Map<string, string> }> {
    if (!sha) return Promise.resolve({ parsed: NOTHING, files: new Map() })
    const known = this.contents.get(sha)
    if (known) {
      this.contents.delete(sha)
      this.contents.set(sha, known)
      return known
    }
    const { dir } = this.ready()
    const next = this.ready()
      // O .env.example é gerado, e os nomes dos dados novos dos dois lados mexem nele.
      .files(sha, [...PROJECT_DIRS, '.env.example'])
      .then((files) => {
        if (!files.has(ROOT_FILE)) return { parsed: NOTHING, files }
        return { parsed: new ProjectFolder(dir, { secrets: { get: () => '', set: () => {} }, copies: '', files }).inspect(), files }
      })
    this.contents.set(sha, next)
    next.catch(() => this.contents.delete(sha))
    if (this.contents.size > 40) this.contents.delete(this.contents.keys().next().value!)
    return next
  }

  private async status(): Promise<Entry[]> {
    const list = await this.ready().list(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames'])
    return list.map((line) => ({ file: line.slice(3), untracked: line.startsWith('??'), staged: line[1] === ' ' }))
  }

  /** As mudanças ainda fora de uma versão, com os arquivos de cada uma. */
  private async changed(): Promise<Working> {
    const { dir } = this.ready()
    const [entries, before] = await Promise.all([this.status(), this.head().then((sha) => this.at(sha))])
    if (!entries.length) return { changes: [], files: new Map(), derived: [], entries }
    const folder = new ProjectFolder(dir, { secrets: { get: () => '', set: () => {} }, copies: '' })
    const after = folder.inspect()
    const { list, files, derived } = group(
      before.parsed,
      after,
      entries.map(({ file }) => file),
      (file) => (existsSync(join(dir, file)) ? readFileSync(join(dir, file), 'utf8') : null),
      this.options.ruleName,
    )
    const needs = needsOf(list, before.parsed.state.content, after.state.content)
    return { changes: list.map((change) => ({ ...change, needs: needs.get(change.key) ?? [] })), files, derived, entries }
  }

  async changes(): Promise<Change[]> {
    return this.turn(async () => (await this.changed()).changes)
  }

  private async between(from: string | null, to: string): Promise<ItemChange[]> {
    const [before, after, names] = await Promise.all([
      this.at(from),
      this.at(to),
      from
        ? this.ready().list(['diff', '--name-only', '-z', '--no-renames', from, to])
        : this.ready().list(['ls-tree', '-r', '-z', '--name-only', '--full-tree', to]),
    ])
    return group(before.parsed, after.parsed, names, (file) => after.files.get(file) ?? null, this.options.ruleName).list
  }

  /** O que mudou em uma versão salva. */
  async versionChanges(sha: string): Promise<ItemChange[]> {
    const id = await this.commitId(sha)
    return this.between(await this.ready().ask(['rev-parse', '--verify', '--quiet', `${id}^1`]), id)
  }

  /** O que uma branch tem de diferente da que recebe as mudanças dela. */
  async branchChanges(name: string): Promise<ItemChange[]> {
    const list = await this.branchList()
    const branch = list.find((item) => item.name === name)
    const target = list.find((item) => item.name === (branch?.target ?? branch?.parent))
    if (!branch || !target) return []
    const [own, other] = [this.tips.get(branch.name)!, this.tips.get(target.name)!]
    return this.between(await this.ready().ask(['merge-base', other, own]), own)
  }

  /** As versões que chegaram ao repositório e ainda não estão aqui, com o que mudou nelas. */
  async incoming(): Promise<{ versions: Commit[]; changes: ItemChange[] }> {
    const git = this.ready()
    const branch = await this.current()
    const upstream = `refs/remotes/${REMOTE}/${branch}`
    const theirs = await git.ask(['rev-parse', '--verify', '--quiet', upstream])
    if (!theirs) return { versions: [], changes: [] }
    const versions = await this.log([`HEAD..${upstream}`])
    if (!versions.length) return { versions, changes: [] }
    return { versions, changes: await this.between(await git.ask(['merge-base', 'HEAD', theirs]), theirs) }
  }

  async outgoing(): Promise<Commit[]> {
    if (!(await this.head())) return []
    const { published } = await this.distance(await this.current())
    return this.log(published ? [`refs/remotes/${REMOTE}/${await this.current()}..HEAD`] : ['HEAD', '--not', `--remotes=${REMOTE}`])
  }

  async history(limit = 200): Promise<Commit[]> {
    return (await this.head()) ? this.log(['-n', String(Math.min(Math.max(1, Math.trunc(limit)), 2000)), 'HEAD']) : []
  }

  private async log(args: string[], files: string[] = []): Promise<Commit[]> {
    const git = this.ready()
    const [text, email, unsent] = await Promise.all([
      git.run(['log', LOG, ...args, '--', ...files]),
      git.ask(['config', 'user.email']),
      git.ask(['rev-list', 'HEAD', '--not', `--remotes=${REMOTE}`]),
    ])
    const local = new Set((unsent ?? '').split('\n'))
    return text.split('\x1e').flatMap((line) => {
      const [sha, author, from, at, message] = line.replace(/^\n/, '').split('\0')
      return message === undefined
        ? []
        : [
            {
              sha: sha!,
              author: author!,
              mine: !!email && from!.toLowerCase() === email.toLowerCase(),
              at: at!,
              message,
              sent: !local.has(sha!),
            },
          ]
    })
  }

  private async commitId(sha: string): Promise<string> {
    if (!/^[0-9a-f]{7,64}$/.test(sha)) throw new Error('Versão desconhecida.')
    return this.ready().run(['rev-parse', '--verify', '--quiet', `${sha}^{commit}`])
  }

  private async current(): Promise<string> {
    const name = await this.ready().ask(['symbolic-ref', '--quiet', '--short', 'HEAD'])
    if (!name) throw new Error('O repositório está fora de uma branch. Escolha uma branch para continuar.')
    return name
  }

  private ref({ name, local }: Pick<BranchView, 'name' | 'local'>): string {
    return local ? `refs/heads/${name}` : `refs/remotes/${REMOTE}/${name}`
  }

  async branches(): Promise<BranchView[]> {
    return this.turn(() => this.branchList())
  }

  private async branchList(): Promise<BranchView[]> {
    const git = this.ready()
    const heads = `refs/remotes/${REMOTE}/`
    const [refs, settings, current, email, graph, sent, trunk] = await Promise.all([
      git.run([
        'for-each-ref',
        '--format=%(refname)%00%(objectname)%00%(committerdate:iso-strict)%00%(authorname)%00%(authoremail:trim)%00%(symref)',
        'refs/heads',
        heads,
      ]),
      git.list(['config', '--local', '-z', '--get-regexp', '^branch\\..*\\.sentinelqa-(origem|destino)$'], { accept: [0, 1] }),
      git.ask(['symbolic-ref', '--quiet', '--short', 'HEAD']),
      git.ask(['config', 'user.email']),
      git.ask(['log', '-n', '20000', '--format=%H %ct %P', '--branches', `--remotes=${REMOTE}`]),
      git.ask(['rev-list', `--remotes=${REMOTE}`]),
      git.ask(['symbolic-ref', '--quiet', '--short', `refs/remotes/${REMOTE}/HEAD`]),
    ])
    const found = new Map<
      string,
      {
        name: string
        tip: string
        at: string
        author: string
        mine: boolean
        local: boolean
        remote: boolean
        sent?: { tip: string; at: string; author: string; mine: boolean }
      }
    >()
    for (const line of refs.split('\n').filter(Boolean)) {
      const [ref, tip, at, author, from, symbolic] = line.split('\0')
      if (symbolic) continue
      const local = ref!.startsWith('refs/heads/')
      const name = ref!.slice(local ? 'refs/heads/'.length : heads.length)
      const known = found.get(name)
      if (known)
        Object.assign(known, {
          remote: true,
          sent: { tip: tip!, at: at!, author: author!, mine: !!email && from?.toLowerCase() === email.toLowerCase() },
        })
      else
        found.set(name, {
          name,
          tip: tip!,
          at: at!,
          author: author!,
          mine: !!email && from?.toLowerCase() === email.toLowerCase(),
          local,
          remote: !local,
        })
    }
    const recorded = { origem: new Map<string, string>(), destino: new Map<string, string>() }
    for (const entry of settings) {
      const [key, ...value] = entry.split('\n')
      const [, name, what] = /^branch\.(.*)\.sentinelqa-(origem|destino)$/s.exec(key!) ?? []
      if (name) recorded[what as 'origem' | 'destino'].set(name, value.join('\n'))
    }
    const commits = (graph ?? '')
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [sha, at, ...parents] = line.split(' ')
        return { sha: sha!, at: Number(at), parents: parents.filter(Boolean) }
      })
    // Fora da branch atual, a cópia local pode estar parada: vale a do repositório quando ela já contém a local.
    const parents = new Map(commits.map((commit) => [commit.sha, commit.parents]))
    const contains = (tip: string, wanted: string) => {
      const seen = new Set([tip])
      for (const sha of seen) {
        if (sha === wanted) return true
        parents.get(sha)?.forEach((parent) => seen.add(parent))
      }
      return false
    }
    for (const branch of found.values()) {
      const { sent: latest } = branch
      delete branch.sent
      if (latest && branch.name !== current && latest.tip !== branch.tip && contains(latest.tip, branch.tip)) Object.assign(branch, latest)
    }
    this.tips = new Map([...found.values()].map(({ name, tip }) => [name, tip]))
    const tree = branchTree(
      commits,
      [...found.values()],
      recorded.origem,
      new Set((sent ?? '').split('\n')),
      trunk?.slice(REMOTE.length + 1),
    )
    return tree.map((item) => {
      const { tip: _tip, ...own } = found.get(item.name)!
      const target = recorded.destino.get(item.name)
      return { ...own, ...item, current: item.name === current, target: target && found.has(target) ? target : item.parent }
    })
  }

  // ---- Ações ----

  async start(): Promise<void> {
    await this.act(
      'Preparando',
      async (git) => {
        await git.run(['init', '-q'])
        // Vale também para um Git que ainda usa master.
        if (!(await this.head())) await git.run(['symbolic-ref', 'HEAD', 'refs/heads/main'])
      },
      'fora',
    )
  }

  async setAuthor(name: string, email: string): Promise<void> {
    const [author, address] = [name.replace(/[\s<>]+/g, ' ').trim(), email.trim()]
    if (!author) throw new Error('Informe o seu nome. Ele aparece em cada versão.')
    if (!/^[^\s@<>]+@[^\s@<>]+$/.test(address)) throw new Error('Informe um e-mail, como nome@empresa.com.')
    await this.act(
      'Salvando',
      async (git) => {
        await git.run(['config', '--local', 'user.name', author])
        await git.run(['config', '--local', 'user.email', address])
      },
      'repositorio',
    )
  }

  /** Registra em uma versão só as mudanças escolhidas. */
  async save(keys: string[], message: string): Promise<void> {
    const text = message.trim()
    if (!text) throw new Error('Diga o que mudou.')
    await this.act('Salvando a versão', async (git) => {
      await this.needAuthor()
      const work = await this.changed()
      const chosen = this.pick(work, keys, 'salvar')
      const files = new Set(chosen.flatMap(({ key }) => work.files.get(key) ?? []))
      if (chosen.some(({ kind }) => kind === 'tela' || kind === 'fluxo')) work.derived.forEach((file) => files.add(file))
      this.refuseSecrets([...files], text)
      const input = [...files].map((file) => `${file}\0`).join('')
      await git.run(['add', '-A', '--pathspec-from-file=-', '--pathspec-file-nul'], { input })
      try {
        await git.run(['commit', '-q', '--only', '-m', text, '--pathspec-from-file=-', '--pathspec-file-nul'], { input })
      } catch (error) {
        await git.run(['reset', '-q', '--pathspec-from-file=-', '--pathspec-file-nul'], { input }).catch(() => {})
        throw error
      }
    })
  }

  private pick({ changes }: Working, keys: string[], verb: 'salvar' | 'descartar'): Change[] {
    const chosen = changes.filter(({ key }) => keys.includes(key))
    if (!chosen.length || chosen.length !== new Set(keys).size)
      throw new Error('As mudanças não são mais as mesmas. Confira a lista e escolha de novo.')
    const name = (key: string) => changes.find((change) => change.key === key)!.name
    for (const change of changes) {
      const has = keys.includes(change.key)
      for (const need of change.needs) {
        // Uma versão sem a tela que o teste usa não abriria. Ao descartar, vale o inverso.
        if (verb === 'salvar' && has && !keys.includes(need))
          throw new Error(`${change.name} depende da mudança em ${name(need)}. Inclua as duas.`)
        if (verb === 'descartar' && !has && keys.includes(need))
          throw new Error(`${change.name} depende da mudança em ${name(need)}. Descarte as duas.`)
      }
    }
    return chosen
  }

  /** Lança o motivo quando um texto tem senha, token ou chave. */
  private secretCheck(): (where: string, text: string, hint: string) => void {
    const project = this.options.project()
    const { environments, data } = project?.content ?? { environments: [], data: [] }
    const own = [...data, ...environments.flatMap((item) => item.data ?? [])].filter(({ secret, value }) => secret && value.length >= 6)
    // No JSON e no código, aspas e barras aparecem com outra escrita.
    const written = own.map(({ name, value }) => ({ name, forms: [value, JSON.stringify(value).slice(1, -1)] }))
    return (where, text, hint) => {
      const found = secretIn(text)
      if (found) throw new Error(`${where} tem ${found.what}, na linha ${found.line}. ${hint}`)
      const datum = written.find(({ forms }) => forms.some((form) => text.includes(form)))
      if (datum) throw new Error(`${where} tem o valor de ${datum.name}, que é secreto. ${hint}`)
    }
  }

  private refuseSecrets(files: string[], message: string): void {
    const { dir } = this.ready()
    const check = this.secretCheck()
    const hint = 'Tire o valor de lá antes de salvar a versão.'
    check('A mensagem', message, hint)
    for (const file of files) {
      const path = join(dir, file)
      const reason = existsSync(path) ? secretFile(file) : null
      if (reason) throw new Error(`${file} ${reason} e não pode entrar em uma versão.`)
      if (!existsSync(path) || !statSync(path).isFile()) continue
      const text = textOf(readFileSync(path))
      check(file, text, hint)
      if (/^\.sentinelqa\/(testes|fluxos)\/[^/]+\.json$/.test(file) && hasTypedSecret(text))
        throw new Error(`${file} tem uma senha escrita em um passo. Salve qualquer teste pelo SentinelQA para o valor ir para o cofre.`)
    }
  }

  /** Uma versão pode ter sido salva fora daqui: nada vai para o repositório sem a mesma conferência. */
  private async refuseSecretsSent(branch: string): Promise<void> {
    const git = this.ready()
    const unsent = [`refs/heads/${branch}`, '--not', `--remotes=${REMOTE}`]
    const check = this.secretCheck()
    const hint = 'Nada foi enviado. Apagar agora não basta, porque o valor continua nessa versão: desfaça-a com o Git e troque a senha ou o token.'
    for (const text of (await git.run(['log', '-z', '--format=%H %B', ...unsent])).split('\0').filter(Boolean))
      check(`A mensagem da versão ${text.slice(0, 7)}`, text.slice(text.indexOf(' ') + 1), hint)
    const objects = (await git.run(['rev-list', '--objects', ...unsent])).split('\n').flatMap((line) => {
      const [id, file] = [line.slice(0, line.indexOf(' ')), line.slice(line.indexOf(' ') + 1)]
      return line.includes(' ') && file ? [{ id, file }] : []
    })
    if (!objects.length) return
    const about = await git.run(['cat-file', '--batch-check=%(objecttype) %(objectsize)'], { input: objects.map(({ id }) => `${id}\n`).join('') })
    const kinds = about.split('\n')
    const files = objects.filter((_, index) => /^blob /.test(kinds[index]!) && Number(kinds[index]!.slice(5)) <= 5 * 1024 * 1024)
    for (const { file } of files) {
      const reason = secretFile(file)
      if (reason) throw new Error(`${file} ${reason} e está em uma versão a enviar. ${hint}`)
    }
    for (let at = 0; at < files.length; at += 500) {
      const part = files.slice(at, at + 500)
      const contents = await git.blobs(part.map(({ id }) => id))
      contents.forEach((content, index) => content && check(part[index]!.file, textOf(content), hint))
    }
  }

  /** Volta à última versão salva e guarda por 30 dias o que foi descartado. */
  async discard(keys: string[]): Promise<string> {
    return this.act('Descartando', async (git) => {
      const work = await this.changed()
      const chosen = this.pick(work, keys, 'descartar')
      const files = new Set(chosen.flatMap(({ key }) => work.files.get(key) ?? []))
      if (chosen.some(({ kind }) => kind === 'tela' || kind === 'fluxo')) work.derived.forEach((file) => files.add(file))
      const head = await this.head()
      if (!head) throw new Error('Ainda não há uma versão para a qual voltar. Salve a primeira antes de descartar.')
      const known = await this.names(head)
      if (files.has(ROOT_FILE) && !known.has(ROOT_FILE)) throw new Error('Sem a base do projeto, ele não abre mais. Salve uma versão dela.')
      const id = this.keep([...files], chosen.map(({ name }) => name), await this.current())
      const back = [...files].filter((file) => known.has(file))
      const input = (names: string[]) => names.map((file) => `${file}\0`).join('')
      if (back.length) await git.run(['checkout', 'HEAD', '--pathspec-from-file=-', '--pathspec-file-nul'], { input: input(back) })
      const fresh = [...files].filter((file) => !known.has(file))
      if (fresh.length)
        await git.run(['rm', '-q', '--cached', '--ignore-unmatch', '--pathspec-from-file=-', '--pathspec-file-nul'], {
          input: input(fresh),
        })
      for (const file of fresh) rmSync(join(git.dir, file), { force: true })
      return id
    })
  }

  /** Copia arquivos para Descartadas, de onde voltam por 30 dias. */
  private keep(files: string[], names: string[], branch: string): string {
    const { dir } = this.ready()
    const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 4)}`
    const copy = join(this.copies(), id)
    const list = files.map((file) => ({ file, there: existsSync(join(dir, file)) }))
    for (const { file, there } of list) {
      if (!there) continue
      mkdirSync(dirname(join(copy, 'arquivos', file)), { recursive: true })
      writeFileSync(join(copy, 'arquivos', file), readFileSync(join(dir, file)))
    }
    mkdirSync(copy, { recursive: true })
    writeFileSync(join(copy, 'descarte.json'), JSON.stringify({ at: new Date().toISOString(), branch, names, files: list }))
    return id
  }

  /** Guarda a mudança de um teste que ainda não foi salva, antes de outra passar por cima. */
  async keepTest(id: number): Promise<void> {
    const uid = this.options.project()?.uidOf(id)
    await this.turn(async () => {
      if (this.view?.state !== 'pronto' || !uid) return
      const { changes, files } = await this.changed()
      const change = changes.find(({ key }) => key === keyOf('teste', uid))
      if (change) this.keep(files.get(change.key) ?? [], [change.name], await this.current())
    })
  }

  /** Os arquivos de uma versão. */
  private async names(revision: string): Promise<Set<string>> {
    return new Set(await this.ready().list(['ls-tree', '-r', '-z', '--name-only', '--full-tree', revision]))
  }

  private copies(): string {
    return join(this.options.copies, this.options.project()!.state.content.id.replace(/[^\w-]/g, ''))
  }

  /** O que foi descartado nos últimos 30 dias. O que passou disso é apagado. */
  discarded(): Discarded[] {
    const dir = this.options.project() ? this.copies() : ''
    if (!dir || !existsSync(dir)) return []
    return readdirSync(dir)
      .flatMap((id) => {
        try {
          const { at, branch, names } = JSON.parse(readFileSync(join(dir, id, 'descarte.json'), 'utf8')) as Discarded
          if (Date.now() - Date.parse(at) <= KEPT_DAYS * DAYS) return [{ id, at, branch, names }]
          rmSync(join(dir, id), { recursive: true, force: true })
          return []
        } catch {
          return []
        }
      })
      .sort((a, b) => b.at.localeCompare(a.at))
  }

  /** Traz de volta uma mudança descartada, sem passar por cima de outra. */
  async restoreDiscarded(id: string): Promise<void> {
    if (!this.discarded().some((item) => item.id === id)) throw new Error('Esta cópia não existe mais.')
    await this.act('Restaurando', async (git) => {
      const copy = join(this.copies(), id)
      const { files } = JSON.parse(readFileSync(join(copy, 'descarte.json'), 'utf8')) as { files: { file: string; there: boolean }[] }
      const changed = new Set((await this.status()).map(({ file }) => file))
      // Um item renomeado depois do descarte já tem o código em outro lugar, e ficaria com dois.
      const place = (path: string): string[] => {
        const kind = (['teste', 'tela', 'fluxo'] as const).find((item) => path.includes(`/${DIRS[item]}/`))
        if (!kind || !existsSync(path)) return []
        try {
          const where: unknown = JSON.parse(readFileSync(path, 'utf8')).arquivo
          return typeof where === 'string' && PLACE[kind].test(where) ? outputs(kind, where) : []
        } catch {
          return []
        }
      }
      const back = new Set(files.map(({ file }) => file))
      const moved = files.flatMap(({ file, there }) => (there ? place(join(git.dir, ...file.split('/'))) : [])).filter((file) => !back.has(file))
      if ([...back, ...moved].some((file) => changed.has(file)))
        throw new Error('Estes itens têm outras mudanças a salvar. Salve uma versão antes de restaurar.')
      for (const file of moved) rmSync(join(git.dir, file), { force: true })
      for (const { file, there } of files) {
        const path = join(git.dir, file)
        if (!there) rmSync(path, { force: true })
        else {
          mkdirSync(dirname(path), { recursive: true })
          writeFileSync(path, readFileSync(join(copy, 'arquivos', file)))
        }
      }
      rmSync(copy, { recursive: true, force: true })
    })
  }

  /** Confere as novidades sem mudar nada aqui. Por conta própria, nunca abre a janela de login. */
  async check(byPerson: boolean): Promise<void> {
    if (!byPerson && (Date.now() - this.checked.tried < 5 * 60_000 || this.working)) return
    if (this.view?.state !== 'pronto' || !this.view.remote) return
    const quiet = async () => {
      try {
        await this.fetch(byPerson)
      } catch (error) {
        if (byPerson) throw error
      }
    }
    if (byPerson) await this.act('Conferindo', quiet)
    else
      await this.turn(async () => {
        await quiet()
        await this.update()
      })
  }

  private async fetch(login: boolean): Promise<void> {
    this.checked.tried = Date.now()
    try {
      await this.ready().run(['fetch', '--prune', '--quiet', REMOTE], { login, network: true, timeout: login ? 5 * 60_000 : 30_000 })
      this.checked = { ...this.checked, at: new Date().toISOString(), problem: null }
    } catch (error) {
      this.checked.problem = error instanceof Error ? error.message : String(error)
      throw error
    }
  }

  /** Recebe o que há e, sem conflito, envia o que falta. */
  async sync(): Promise<'pronto' | 'conflito'> {
    return this.act('Conferindo o repositório', async () => {
      await this.fetch(true)
      const branch = await this.current()
      const { behind } = await this.distance(branch)
      if (behind) {
        this.say(`Recebendo ${behind}`)
        if ((await this.integrate(`refs/remotes/${REMOTE}/${branch}`, branch)) === 'conflito') return 'conflito'
      }
      const { ahead, published } = await this.distance(branch)
      if (ahead || !published) {
        this.say(`Enviando ${ahead}`)
        await this.push(branch)
      }
      return 'pronto'
    })
  }

  /** Só recebe, sem enviar. */
  async receive(): Promise<'pronto' | 'conflito'> {
    return this.act('Recebendo', async () => {
      await this.fetch(true)
      const branch = await this.current()
      return this.integrate(`refs/remotes/${REMOTE}/${branch}`, branch)
    })
  }

  async send(): Promise<void> {
    await this.act('Enviando', async () => this.push(await this.current()))
  }

  /** Traz para a branch atual o que há em outra. */
  async bring(name: string): Promise<'pronto' | 'conflito'> {
    return this.act(`Trazendo de ${name}`, async () => {
      const branch = (await this.branchList()).find((item) => item.name === name)
      if (!branch || branch.current) throw new Error(`A branch ${name} não existe mais.`)
      const { remote } = await this.remote()
      if (remote && branch.remote) await this.fetch(true)
      return this.integrate(branch.remote ? `refs/remotes/${REMOTE}/${name}` : `refs/heads/${name}`, name)
    })
  }

  /** Nunca força: um envio que apagaria versões de alguém é recusado pelo repositório. */
  private async push(branch: string): Promise<void> {
    if (!(await this.remote()).remote) throw new Error('Este projeto ainda não está ligado a um repositório.')
    if (!(await this.head())) throw new Error('Salve uma versão antes de enviar.')
    await this.refuseSecretsSent(branch)
    await this.ready().run(['push', '--quiet', '--set-upstream', REMOTE, `refs/heads/${branch}:refs/heads/${branch}`], {
      login: true,
      network: true,
      timeout: 5 * 60_000,
    })
    this.checked = { ...this.checked, at: new Date().toISOString(), problem: null }
  }

  private async integrate(ref: string, from: string): Promise<'pronto' | 'conflito'> {
    const git = this.ready()
    const [mine, theirs] = await Promise.all([this.head(), git.ask(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])])
    if (!theirs) return 'pronto'
    if (!mine) throw new Error('Salve uma versão antes de receber.')
    const base = await git.ask(['merge-base', mine, theirs])
    if (!base) throw new Error('As duas histórias não têm nenhuma versão em comum, e o SentinelQA não as junta.')
    if (base === theirs) return 'pronto'
    const reason = this.options.busy()
    if (reason) throw new Error(reason)
    this.sameProject(await this.at(theirs))
    await this.refuseOverwrite(theirs)
    if (base === mine) {
      await git.run(['merge', '--ff-only', '--quiet', theirs])
      return 'pronto'
    }
    await this.needAuthor()
    await this.needClean()
    const [first, own, other] = await Promise.all([this.at(base), this.at(mine), this.at(theirs)])
    const merge = new ProjectMerge(first.files, own.files, other.files)
    const [, ...names] = await git.list(['merge-tree', '--write-tree', '-z', '--name-only', '--no-messages', mine, theirs], {
      accept: [0, 1],
    })
    const { owned } = merge
    // O código comum que os dois lados têm como o aplicativo gerou é gerado de novo.
    const ours = (file: string) =>
      [own, other].every(({ files }) => !files.has(file) || signatureOf(files.get(file)!) === 'certa') &&
      BASE.test(file) &&
      (own.files.has(file) || other.files.has(file))
    const others = [...new Set(names)].filter((file) => !owned.has(file) && !ours(file))
    const view = await this.describe(from, mine, theirs, base, merge, others)
    this.pending = { from, mine, theirs, merge, others, view }
    if (view.conflicts.length) return 'conflito'
    await this.finish(new Map())
    return 'pronto'
  }

  /**
   * O que chega não passa por cima de um arquivo que só existe neste computador, como um .env que o Git ignora,
   * nem traz um atalho que levaria a gravação para fora da pasta.
   */
  private async refuseOverwrite(theirs: string): Promise<void> {
    const git = this.ready()
    const links = (await git.list(['ls-tree', '-r', '-z', '--full-tree', theirs])).filter((line) => line.startsWith('120000 '))
    const link = links.map((line) => line.slice(line.indexOf('\t') + 1)).find((file) => PROJECT_DIRS.includes(file.split('/')[0]!))
    if (link) throw new Error(`${link} é um atalho para outro lugar, e o SentinelQA não o recebe. Nada mudou aqui.`)
    // O Windows não distingue maiúsculas: um nome que só muda nisso é o mesmo arquivo.
    const mine = new Set([...((await this.head()) ? await this.names('HEAD') : [])].map((file) => file.toLowerCase()))
    const file = [...(await this.names(theirs))].find((name) => !mine.has(name.toLowerCase()) && existsSync(join(git.dir, name)))
    if (file)
      throw new Error(`${file} existe só neste computador, e outro com o mesmo nome chegaria por cima. Mude o nome ou o lugar do seu e tente de novo.`)
  }

  private sameProject({ parsed }: { parsed: Parsed }): void {
    if (parsed.state.content.id !== this.options.project()!.state.content.id)
      throw new Error('Lá está outro projeto, ou nenhum projeto do SentinelQA. Nada mudou aqui.')
  }

  private async describe(
    from: string,
    mine: string,
    theirs: string,
    base: string,
    merge: ProjectMerge,
    others: string[],
  ): Promise<Joining> {
    const [own, other, arrived] = await Promise.all([this.at(mine), this.at(theirs), this.between(base, theirs)])
    const sides = new Map(
      compareContents(own.parsed.state.content, other.parsed.state.content, this.options.ruleName).map((item) => [item.key, item]),
    )
    const last = async (sha: string, files: string[], gone: boolean) => {
      const [commit] = await this.log(['-n', '1', `${base}..${sha}`], files)
      return { gone, author: commit?.author ?? '', mine: commit?.mine ?? false, at: commit?.at ?? '' }
    }
    const nameOf = (kind: string, id: string) => {
      for (const { parsed } of [own, other]) {
        const { tests, screens, methods, suites } = parsed.state.content
        const found = [
          ...tests.map((item) => ({ id: item.uid, name: item.name })),
          ...screens,
          ...methods.map((item) => ({ id: item.uid, name: item.name })),
          ...suites,
        ].find((item) => item.id === id)
        if (found) return found.name
      }
      if (kind === 'opcao') return OPTIONS_NAME
      return kind === 'arquivo'
        ? id === ROOT_FILE
          ? 'Configuração do projeto'
          : id
        : id === 'ambientes'
          ? 'Ambientes'
          : id === 'dados'
            ? 'Dados de qualquer ambiente'
            : id
    }
    const conflicts = await Promise.all([
      ...merge.conflicts.map(async ({ key, kind, id, mineGone, theirsGone, both }) => {
        const place = (parsed: Parsed) => parsed.places.get(id)
        const files = [own, other].flatMap(({ parsed }) =>
          place(parsed) ? [...outputs(kind as ItemKind, place(parsed)!), ...(kind === 'teste' ? [tableFile(place(parsed)!)] : [])] : [],
        )
        const main = kind === 'dado' ? `data/${id}.json` : kind === 'opcao' ? OPTIONS_FILE : kind === 'arquivo' ? id : `${DIRS[kind as keyof typeof DIRS]}/${id}.json`
        const side = sides.get(key)
        const [a, b] = await Promise.all([last(mine, [main, ...files], mineGone), last(theirs, [main, ...files], theirsGone)])
        return { key, kind, name: nameOf(kind, id), mine: a, theirs: b, both, rows: side?.rows ?? [], lines: side?.lines ?? [] }
      }),
      ...others.map(async (file) => {
        const there = async (sha: string) => (await this.ready().ask(['cat-file', '-e', `${sha}:${file}`])) !== null
        const [a, b] = await Promise.all([last(mine, [file], !(await there(mine))), last(theirs, [file], !(await there(theirs)))])
        return { key: keyOf('arquivo', file), kind: 'arquivo' as const, name: file, mine: a, theirs: b, both: false, rows: [], lines: [] }
      }),
    ])
    const open = new Set(conflicts.map(({ key }) => key))
    return {
      from,
      conflicts,
      joined: arrived.filter(({ key }) => !open.has(key)).map(({ key, kind, name, how }) => ({ key, kind, name, how })),
    }
  }

  /** Conclui a junção com todas as escolhas feitas. Até aqui, nenhum arquivo mudou. */
  async conclude(choices: Record<string, Choice>): Promise<void> {
    await this.act('Juntando as versões', async () => {
      if (!this.pending) throw new Error('Não há uma junção em andamento.')
      await this.needClean()
      await this.finish(new Map(Object.entries(choices)))
    })
  }

  /** Desiste da junção. Nada foi gravado, e o projeto continua como estava. */
  async giveUp(): Promise<void> {
    this.pending = null
    await this.refresh()
  }

  private async finish(choices: Map<string, Choice>): Promise<void> {
    const git = this.ready()
    const { from, mine, theirs, merge, others } = this.pending!
    if ((await this.head()) !== mine) {
      this.pending = null
      throw new Error('A branch mudou enquanto você escolhia. Receba de novo.')
    }
    for (const file of others) {
      const choice = choices.get(keyOf('arquivo', file))
      if (!choice) throw new Error(`Falta escolher a versão de ${file}.`)
      if (choice === 'duas') throw new Error(`Não dá para ficar com as duas versões de ${file}.`)
    }
    const { files, generated } = merge.resolve(choices)
    const before = new Set((await this.status()).map(({ file }) => file))
    const mark = await this.inside(MARK)
    writeFileSync(mark, JSON.stringify({ mine, theirs, before: [...before] }))
    try {
      await git.run(['merge', '--no-commit', '--no-ff', '--quiet', theirs], { accept: [0, 1] })
      if (!existsSync(await this.inside('MERGE_HEAD'))) throw new Error('O Git não começou a junção.')
      const put = (file: string, text: string | null) => {
        const path = join(git.dir, file)
        if (text === null) return rmSync(path, { force: true })
        mkdirSync(dirname(path), { recursive: true })
        writeFileSync(path, text)
      }
      for (const [file, text] of files) put(file, text)
      const conflicted = new Set((await git.list(['diff', '--name-only', '-z', '--diff-filter=U'])).filter((file) => !files.has(file)))
      for (const file of others) {
        const side = choices.get(keyOf('arquivo', file)) === 'outra' ? theirs : mine
        const [content] = await git.blobs([`${side}:${file}`])
        if (content) writeFileSync(join(git.dir, file), content)
        else rmSync(join(git.dir, file), { force: true })
        conflicted.delete(file)
      }
      // Com marcas de conflito, o código gerado não serve. Ele é refeito a partir dos itens.
      for (const file of conflicted) put(file, null)
      new ProjectFolder(git.dir, { secrets: { get: () => '', set: () => {} }, copies: join(this.copies(), 'gerados') }).rebuild(generated)
      await this.stage(before)
      if ((await git.list(['ls-files', '-u', '-z'])).length) throw new Error('Sobrou um conflito que o SentinelQA não sabe resolver.')
      await git.run([
        'commit',
        '-q',
        '-m',
        from === (await this.current()) ? `Junta as mudanças recebidas de ${from}` : `Traz as mudanças de ${from}`,
      ])
    } catch (error) {
      try {
        await this.undoMerge(before, theirs)
        rmSync(mark, { force: true })
      } catch {
        // A marca fica, e a próxima leitura tenta desfazer de novo.
      }
      throw error
    }
    rmSync(mark, { force: true })
    this.pending = null
  }

  private async stage(before: Set<string>): Promise<void> {
    // O que a junção já preparou fica de fora: um arquivo apagado por ela não existe mais para o Git achar.
    const files = (await this.status()).filter(({ file, staged }) => !staged && !before.has(file))
    if (files.length)
      await this.ready().run(['add', '-A', '--pathspec-from-file=-', '--pathspec-file-nul'], {
        input: files.map(({ file }) => `${file}\0`).join(''),
      })
  }

  /** Antes da junção não havia mudança a salvar: o que difere em um arquivo do projeto veio dela. */
  private async undoMerge(before: Set<string>, theirs: string): Promise<void> {
    if (!existsSync(await this.inside('MERGE_HEAD'))) return
    const known = new Set([...(await this.names('HEAD')), ...(await this.names(theirs))])
    const strange = (await this.status()).filter(({ file }) => !known.has(file) && !PROJECT_DIRS.includes(file.split('/')[0]!))
    await this.stage(new Set([...before, ...strange.map(({ file }) => file)]))
    await this.ready().run(['merge', '--abort'])
  }

  /** Uma junção daqui que não terminou é desfeita. Null quando não há nenhuma. */
  private async recover(): Promise<'desfeita' | 'presa' | null> {
    if (this.working) return null
    const mark = await this.inside(MARK)
    if (!existsSync(mark)) return null
    let saved: { mine: string; theirs: string; before: string[] } | null = null
    try {
      saved = JSON.parse(readFileSync(mark, 'utf8'))
    } catch {
      // O aplicativo fechou antes de terminar de escrever a marca: a junção nem começou.
    }
    if (!saved || (await this.head()) !== saved.mine || !existsSync(await this.inside('MERGE_HEAD'))) {
      rmSync(mark, { force: true })
      return null
    }
    try {
      // Depois da queda, a pessoa pode ter mexido na pasta: nada é desfeito sem uma cópia.
      const files = (await this.status()).map(({ file }) => file).filter((file) => !saved.before.includes(file))
      const own = await this.touched(files, [saved.mine, saved.theirs])
      if (own.length) this.keep(own, ['Junção interrompida'], (await this.ready().ask(['symbolic-ref', '--quiet', '--short', 'HEAD'])) ?? '')
      await this.undoMerge(new Set(saved.before), saved.theirs)
    } catch {
      return 'presa'
    }
    rmSync(mark, { force: true })
    this.options.reload()
    return 'desfeita'
  }

  /** Dos arquivos, os que estão diferentes de todas estas versões. */
  private async touched(files: string[], revisions: string[]): Promise<string[]> {
    const git = this.ready()
    const there = files.filter((file) => existsSync(join(git.dir, file)) && statSync(join(git.dir, file)).isFile())
    const blobs = await git.blobs(revisions.flatMap((sha) => there.map((file) => `${sha}:${file}`)))
    const plain = (content: Buffer) => content.toString('latin1').replace(/\r\n/g, '\n')
    return there.filter((file, index) => {
      const now = plain(readFileSync(join(git.dir, file)))
      return revisions.every((_, side) => {
        const blob = blobs[side * there.length + index]
        return !blob || plain(blob) !== now
      })
    })
  }

  async switchTo(name: string, carry: boolean): Promise<void> {
    await this.act(
      `Trocando para ${name}`,
      async (git) => {
        const branch = (await this.branchList()).find((item) => item.name === name)
        if (!branch) throw new Error(`A branch ${name} não existe mais.`)
        if (branch.current) return
        const there = await git.run(['rev-parse', this.ref(branch)])
        this.sameProject(await this.at(there))
        await this.refuseOverwrite(there)
        if (!carry && (await this.changed()).changes.length)
          throw new Error('Há mudanças a salvar. Salve uma versão ou leve as mudanças junto.')
        await git.run(
          branch.local
            ? ['switch', '--quiet', '--no-guess', name]
            : ['switch', '--quiet', '--create', name, '--track', `${REMOTE}/${name}`],
        )
      },
      'repositorio',
    )
  }

  /** Cria a partir da branch atual, leva junto o que falta salvar e registra a origem. */
  async createBranch(name: string): Promise<void> {
    const wanted = name.trim().replace(/\s+/g, '-')
    await this.act('Criando a branch', async (git) => {
      if (!wanted || wanted.startsWith('-') || (await git.ask(['check-ref-format', '--branch', wanted])) !== wanted)
        throw new Error('Use letras, números e hífens no nome, como cupom-desconto.')
      if (!(await this.head())) throw new Error('Salve a primeira versão antes de criar uma branch.')
      const list = await this.branchList()
      if (list.some((item) => item.name.toLowerCase() === wanted.toLowerCase()))
        throw new Error(`Já existe uma branch com o nome ${wanted}.`)
      // Para o Git, a barra separa pastas: "loja" e "loja/cupom" não podem existir juntas.
      const near = list.find(({ name: other }) => other.startsWith(`${wanted}/`) || wanted.startsWith(`${other}/`))
      if (near) throw new Error(`Este nome não pode existir junto com a branch ${near.name}. Troque a barra por hífen, como ${wanted.replaceAll('/', '-')}.`)
      const parent = await this.current()
      await git.run(['switch', '--quiet', '--no-track', '--create', wanted])
      await git.run(['config', '--local', `branch.${wanted}.sentinelqa-origem`, parent])
    })
  }

  /** Corrige de qual branch esta nasceu, ou para onde vai. */
  async setLink(name: string, what: 'origem' | 'destino', other: string): Promise<void> {
    await this.act('Salvando', async (git) => {
      const list = await this.branchList()
      if (![name, other].every((wanted) => list.some((item) => item.name === wanted)) || name === other)
        throw new Error('Escolha outra branch.')
      if (what === 'origem') {
        let next: string | null = other
        for (let steps = 0; next && steps <= list.length; steps++) {
          if (next === name) throw new Error(`${other} nasceu de ${name}, e uma não pode ser a origem da outra.`)
          const from: BranchView | undefined = list.find((item) => item.name === next)
          next = from?.sure ? from.parent : null
        }
      }
      await git.run(['config', '--local', `branch.${name}.sentinelqa-${what}`, other])
    })
  }

  private remoteUrl(text: string): string {
    const url = text.trim()
    if (withoutCredentials(url) !== url && !/^ssh:\/\/git@/i.test(url))
      throw new Error('Cole o endereço sem usuário e senha. O login é feito pelo Git, no navegador.')
    if (url.startsWith('-') || (!/^(https?|ssh):\/\/[^\s]+$/i.test(url) && !/^[\w.-]+@[\w.-]+:[^\s]+$/.test(url) && !isAbsolute(url)))
      throw new Error('Cole o endereço do repositório, como https://github.com/time/loja-testes.')
    return url
  }

  /** O que seria publicado. Um repositório que já tem conteúdo é recusado. */
  async publishPreview(text: string): Promise<PublishPreview> {
    const url = this.remoteUrl(text)
    return this.act('Conferindo o repositório', async (git) => {
      if (!(await this.head())) throw new Error('Salve uma versão antes de publicar.')
      if ((await git.run(['ls-remote', '--quiet', '--', url], { login: true, network: true, timeout: 5 * 60_000 })).trim())
        throw new Error('Este repositório já tem conteúdo. Crie um vazio, sem README, para não misturar os dois.')
      const { tests, methods, screens } = (await this.at(await this.head())).parsed.state.content
      return {
        url,
        branch: await this.current(),
        versions: Number(await git.run(['rev-list', '--count', 'HEAD'])),
        tests: tests.map(({ name }) => name),
        flows: methods.map(({ name }) => name),
        screens: screens.map(({ name }) => name),
        others: [...(await this.names('HEAD'))].filter((file) => !PROJECT_DIRS.includes(file.split('/')[0]!) && !BASE.test(file)),
        unsaved: (await this.changed()).changes.length,
      }
    })
  }

  async publish(text: string): Promise<void> {
    const url = this.remoteUrl(text)
    await this.publishPreview(url)
    await this.act('Enviando', async (git) => {
      if ((await this.remote()).remote) throw new Error('Este projeto já está ligado a um repositório.')
      await git.run(['remote', 'add', REMOTE, url])
      try {
        await this.push(await this.current())
      } catch (error) {
        // Sem o envio, a ligação não valeu.
        await git.run(['remote', 'remove', REMOTE])
        throw error
      }
    })
  }

  /** Endereço da comparação no GitHub, depois de enviar o que faltar. */
  async pullRequest(): Promise<string> {
    return this.act('Preparando a revisão', async () => {
      const branch = await this.current()
      const { remote } = await this.remote()
      if (!remote?.github) throw new Error('A página de revisão só é aberta para repositórios do GitHub.')
      const own = (await this.branchList()).find((item) => item.current)
      if (!own?.target) throw new Error('Esta branch não tem uma que receba as mudanças. Crie outra branch para pedir revisão.')
      const { ahead, published } = await this.distance(branch)
      if (ahead || !published) await this.push(branch)
      return pullRequestUrl(remote.github, own.target, branch)
    })
  }

  // ---- Linhagem de um teste ----

  async lineage(id: number): Promise<TestLineage> {
    const project = this.options.project()
    const uid = project?.uidOf(id)
    const test = project?.content.tests.find((item) => item.uid === uid)
    if (!project || !uid || !test) throw new Error('Este teste não está no projeto.')
    const about = {
      origin: test.copyOf ? this.origin(project, test.copyOf) : null,
      copies: project.content.tests.flatMap((item) =>
        item.copyOf === uid ? [{ id: project.tests().find((found) => project.uidOf(found.id) === item.uid)!.id, name: item.name }] : [],
      ),
    }
    if (this.view?.state !== 'pronto') return { unsaved: [], versions: [], branches: [], ...about }
    const git = this.ready()
    const head = await this.head()
    const place = project.folder.inspect().places.get(uid)
    const files = [`${DIRS.teste}/${uid}.json`, ...(place ? [tableFile(place)] : [])]
    const commits = head ? await this.log(['-n', '100', 'HEAD'], files) : []
    const key = keyOf('teste', uid)
    const versions = []
    for (const commit of commits.slice(0, 30)) {
      const parent = await git.ask(['rev-parse', '--verify', '--quiet', `${commit.sha}^1`])
      const [before, after] = await Promise.all([this.at(parent), this.at(commit.sha)])
      const own = (parsed: Parsed): ProjectContent => ({
        ...NOTHING.state.content,
        tests: parsed.state.content.tests.filter((item) => item.uid === uid),
      })
      const [change] = compareContents(own(before.parsed), own(after.parsed), this.options.ruleName)
      versions.push({ ...commit, lines: change?.how === 'novo' ? [`Criado com ${change.lines[0]}`] : (change?.lines ?? []) })
    }
    const list = (await this.branchList()).filter((branch) => !branch.current)
    const names = [...(head ? [`HEAD`] : []), ...list.map((branch) => this.tips.get(branch.name)!)].flatMap((ref) =>
      files.map((file) => `${ref}:${file}`),
    )
    const blobs = await git.blobs(names)
    const text = (at: number) => files.map((_file, index) => blobs[at * files.length + index]?.toString('utf8') ?? null)
    const mine = JSON.stringify(text(0))
    return {
      unsaved: (await this.changed()).changes.find((change) => change.key === key)?.lines ?? [],
      versions,
      branches: list.map(({ name }, index) => {
        const theirs = text(index + 1)
        return {
          name,
          state:
            theirs[0] === null ? ('nao-existe' as const) : JSON.stringify(theirs) === mine ? ('igual' as const) : ('diferente' as const),
        }
      }),
      ...about,
    }
  }

  private origin(project: OpenProject, uid: string): TestLineage['origin'] {
    const found = project.content.tests.find((item) => item.uid === uid)
    return found
      ? { id: project.tests().find((item) => project.uidOf(item.id) === uid)!.id, name: found.name }
      : { id: null, name: 'Um teste que não está mais no projeto' }
  }

  /** O teste em uma versão, comparado com o de agora. */
  async compareTest(id: number, sha: string): Promise<ItemChange | null> {
    const project = this.options.project()!
    const uid = project.uidOf(id)
    const { parsed } = await this.at(await this.commitId(sha))
    const only = (content: ProjectContent): ProjectContent => ({
      ...NOTHING.state.content,
      tests: content.tests.filter((item) => item.uid === uid),
    })
    return compareContents(only(parsed.state.content), only(project.content), this.options.ruleName)[0] ?? null
  }

  /** O conteúdo de um teste em uma versão, pronto para virar uma mudança nova. */
  async testAt(id: number, sha: string): Promise<Omit<TestCase, 'id' | 'lastRun' | 'createdAt'>> {
    const project = this.options.project()
    const uid = project?.uidOf(id)
    if (!project || !uid) throw new Error('Este teste não está no projeto.')
    const { parsed } = await this.at(await this.commitId(sha))
    const { tests, methods } = parsed.state.content
    const test = tests.find((item) => item.uid === uid)
    if (!test) throw new Error('O teste não pôde ser lido nesta versão.')
    const now = new Map(project.content.methods.map((method) => [method.uid, method.name]))
    const steps = test.steps.map((step) => {
      if (step.action !== 'usar') return step
      const flow = methods.find(({ name }) => name === step.method)
      const name = flow && now.get(flow.uid)
      if (!name) throw new Error(`Esta versão usa o fluxo ${step.method}, que não existe mais no projeto.`)
      return { ...step, method: name }
    })
    const { feature, name, folder, tags, covers, session, viewport, examples } = test
    return {
      feature,
      name,
      viewport,
      steps,
      examples: examples ?? null,
      folder: folder ?? '',
      tags: tags ?? [],
      covers: covers ?? [],
      session: session ?? '',
    }
  }

  // ---- Base ----

  /** Uma ação está mexendo na pasta ou falando com o repositório. */
  get active(): boolean {
    return this.working !== null
  }

  cancel(): void {
    this.git?.cancel()
  }

  private ready(): Git {
    if (!this.git) throw new Error('Nenhum projeto aberto, ou o Git não está instalado.')
    return this.git
  }

  private async needAuthor(): Promise<void> {
    const git = this.ready()
    if (!(await git.ask(['config', 'user.name'])) || !(await git.ask(['config', 'user.email'])))
      throw new Error('Diga antes quem está salvando: nome e e-mail.')
  }

  private async needClean(): Promise<void> {
    const dirty = (await this.status()).some(({ file, untracked }) => !untracked || PROJECT_DIRS.some((dir) => file.startsWith(`${dir}/`)))
    if (dirty) throw new Error('Há mudanças suas e do outro lado para juntar. Salve uma versão antes de receber.')
  }

  private say(text: string): void {
    this.working = text
    if (this.view) this.options.onChange((this.view = { ...this.view, working: text }))
  }

  /** Uma coisa por vez: duas ações do Git ao mesmo tempo disputariam a pasta. */
  private turn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work)
    this.queue = next.catch(() => {})
    return next
  }

  private act<T>(label: string, work: (git: Git) => Promise<T>, place: 'fora' | 'repositorio' | 'branch' = 'branch'): Promise<T> {
    return this.turn(async () => {
      const reason = this.options.busy()
      if (reason) throw new Error(reason)
      const project = this.options.project()
      if (!project) throw new Error('Nenhum projeto aberto.')
      if (this.git?.dir !== project.folder.dir) await this.look()
      const git = this.ready()
      const top = await git.ask(['rev-parse', '--show-toplevel'])
      // Um repositório em volta do projeto não é dele: nada aqui pode agir lá.
      if (top !== null && realpathSync(top) !== realpathSync(git.dir))
        throw new Error(`O projeto está dentro de outro repositório, em ${top}. Nesse caso, use o Git por fora do SentinelQA.`)
      if ((top === null) !== (place === 'fora'))
        throw new Error(top === null ? 'Este projeto ainda não guarda versões.' : 'Este projeto já guarda versões.')
      const danger = top !== null && (await git.runsPrograms())
      if (danger) throw new Error(hostile(danger))
      if (place === 'branch') await this.current()
      const operation = top !== null ? await this.operation() : null
      if (operation) throw new Error(`Há ${operation} em andamento neste repositório. Termine ou cancele antes de continuar.`)
      // Um teste pode ter começado durante a conferência acima.
      const late = this.options.busy()
      if (late) throw new Error(late)
      git.allow()
      project.hold = 'Espere a operação de versões terminar.'
      this.say(label)
      try {
        return await work(git)
      } finally {
        project.hold = null
        this.working = null
        this.options.reload()
        await this.update()
      }
    })
  }
}

const hostile = (key: string) =>
  `A configuração deste repositório manda executar um programa (${key}). Por segurança, o SentinelQA não mexe nele. Se foi você que configurou, passe para a configuração global do Git.`

/** O texto de um arquivo, também quando o Windows o gravou em UTF-16. */
function textOf(content: Buffer): string {
  if (content[0] === 0xff && content[1] === 0xfe) return content.toString('utf16le')
  if (content[0] === 0xfe && content[1] === 0xff) return Buffer.from(content.subarray(0, content.length & ~1)).swap16().toString('utf16le')
  return content.toString('utf8')
}

/** Reparte os arquivos que mudaram pelos itens de que são. */
function group(
  before: Parsed,
  after: Parsed,
  names: string[],
  text: (file: string) => string | null,
  ruleName?: (doc: string, rule: string) => string,
) {
  const lost = new Set([...before.broken, ...after.broken])
  const list = compareContents(before.state.content, after.state.content, ruleName).filter(({ id }) => !lost.has(id))
  const owners = new Map<string, { kind: ItemKind | 'suite' | 'dado' | 'opcao'; id: string; name: string; place: string }>()
  for (const { state, places } of [before, after]) {
    const { tests, screens, methods, suites } = state.content
    const own = (kind: ItemKind, id: string, name: string, folder = '') => {
      const place = places.get(id)!
      const item = { kind, id, name, place: folder }
      for (const file of [`${DIRS[kind]}/${id}.json`, ...outputs(kind, place), ...(kind === 'teste' ? [tableFile(place)] : [])])
        owners.set(file, item)
    }
    tests.forEach(({ uid, name, folder }) => own('teste', uid, name, folder))
    screens.forEach(({ id, name }) => own('tela', id, name))
    methods.forEach(({ uid, name }) => own('fluxo', uid, name))
    suites.forEach(({ id, name }) => owners.set(`${DIRS.suite}/${id}.json`, { kind: 'suite', id, name, place: '' }))
  }
  const data = [
    ['dados', 'Dados de qualquer ambiente'],
    ['ambientes', 'Ambientes'],
  ] as const
  for (const [id, name] of data) if (!lost.has(`data/${id}.json`)) owners.set(`data/${id}.json`, { kind: 'dado', id, name, place: '' })

  if (!lost.has(OPTIONS_FILE)) owners.set(OPTIONS_FILE, { kind: 'opcao', id: OPTIONS_ID, name: OPTIONS_NAME, place: '' })

  const files = new Map<string, string[]>()
  const derived: string[] = []
  const base: string[] = []
  const put = (key: string, file: string) => files.set(key, [...(files.get(key) ?? []), file])
  const add = (item: ItemChange) => {
    if (!list.some(({ key }) => key === item.key)) list.push(item)
  }
  const isCode = /^(?:tests|features|pages|flows)\//
  for (const file of names) {
    const owner = owners.get(file)
    const own = owner && keyOf(owner.kind, owner.id)
    if (own && list.some(({ key }) => key === own)) {
      put(own, file)
      continue
    }
    const now = isCode.test(file) || BASE.test(file) ? text(file) : null
    const generated = now === null || signatureOf(now.replace(/\r\n?/g, '\n')) === 'certa'
    if (owner && own) {
      if (isCode.test(file) && generated) {
        derived.push(file)
        continue
      }
      if (owner.kind === 'dado' || owner.kind === 'opcao') {
        base.push(file)
        continue
      }
      put(own, file)
      list.push({
        key: own,
        kind: owner.kind,
        id: owner.id,
        name: owner.name,
        how: 'alterado',
        place: owner.place,
        lines: [isCode.test(file) ? 'O código foi alterado à mão' : 'Só a escrita do arquivo mudou'],
        rows: [],
      })
      continue
    }
    if (BASE.test(file) || file === ROOT_FILE) base.push(file)
    else {
      put(keyOf('arquivo', file), file)
      add({
        key: keyOf('arquivo', file),
        kind: 'arquivo',
        id: file,
        name: file,
        how: 'alterado',
        place: '',
        lines: ['Arquivo fora dos testes'],
        rows: [],
      })
    }
  }
  // O idioma das palavras-chave refaz os .feature, que vão para a versão com a escolha.
  const language = ({ state }: Parsed) => state.content.testStyle?.keywords ?? 'pt'
  const options = keyOf('opcao', OPTIONS_ID)
  if (files.has(options) && language(before) !== language(after))
    for (const file of derived.splice(0)) {
      if (file.endsWith('.feature')) put(options, file)
      else derived.push(file)
    }
  // Sem uma tela ou um fluxo que explique, o código gerado mudou porque o aplicativo mudou.
  const loose = derived.length && !list.some(({ kind }) => kind === 'tela' || kind === 'fluxo') ? derived.splice(0) : []
  if (base.length || loose.length) {
    const key = keyOf('arquivo', 'base')
    files.set(key, [...base, ...loose])
    const how = !before.state.content.id ? 'novo' : 'alterado'
    list.push({
      key,
      kind: 'arquivo',
      id: 'base',
      name: 'Base do projeto',
      how,
      place: '',
      lines: [
        ...base,
        ...(loose.length ? [`Código gerado de novo: ${loose.length === 1 ? '1 arquivo' : `${loose.length} arquivos`}`] : []),
      ],
      rows: [],
    })
  }
  // Um item cuja mudança não chegou a nenhum arquivo não é uma mudança a salvar.
  return { list: list.filter(({ key }) => files.has(key)), files, derived }
}
