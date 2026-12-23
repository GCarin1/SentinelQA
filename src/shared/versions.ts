import type { ChangeKind, DiffRow, ItemChange } from './changes'

/** Uma versão salva: um commit. */
export interface Commit {
  sha: string
  author: string
  /** Feita por quem usa este computador. */
  mine: boolean
  at: string
  message: string
  /** Já está no repositório remoto. */
  sent: boolean
}

export interface BranchView {
  name: string
  current: boolean
  /** Existe neste computador. */
  local: boolean
  /** Existe no repositório remoto. */
  remote: boolean
  parent: string | null
  /** A origem foi registrada ou corrigida pela pessoa. Senão, é a mais provável. */
  sure: boolean
  /** Branch que recebe as mudanças desta. */
  target: string | null
  /** Versões que só esta tem, e as da origem que faltam nela. */
  ahead: number
  behind: number
  at: string
  author: string
  mine: boolean
  /** Quando as linhas se separaram. */
  forkAt: string | null
  /** As versões próprias, da mais antiga à mais nova. */
  commits: { sha: string; at: string; sent: boolean }[]
}

export interface RemoteView {
  url: string
  /** Dono e nome no GitHub, ou null em outro servidor. */
  github: string | null
}

export interface ConflictSide {
  /** Apagou o item. */
  gone: boolean
  author: string
  mine: boolean
  at: string
}
/** Item que mudou dos dois lados na mesma parte. */
export interface Conflict {
  key: string
  kind: ChangeKind
  name: string
  mine: ConflictSide
  theirs: ConflictSide
  /** Dá para ficar com as duas versões. */
  both: boolean
  /** A minha à esquerda e a que chegou à direita. */
  rows: DiffRow[]
  lines: string[]
}
export type Choice = 'minha' | 'outra' | 'duas'
export interface Joining {
  /** De onde vêm as mudanças. */
  from: string
  conflicts: Conflict[]
  /** O que se junta sem escolha. */
  joined: Pick<ItemChange, 'key' | 'kind' | 'name' | 'how'>[]
}

export interface VersionsView {
  state: 'sem-git' | 'sem-repositorio' | 'fora' | 'ocupado' | 'pronto'
  /** Por que as ações não estão disponíveis, ou vazio. */
  reason: string
  branch: string | null
  parent: string | null
  sure: boolean
  target: string | null
  /** Mudanças ainda fora de uma versão. */
  changes: number
  /** Versões a enviar e a receber. */
  ahead: number
  behind: number
  remote: RemoteView | null
  /** A branch já existe no repositório remoto. */
  published: boolean
  checkedAt: string | null
  /** Por que a última conferência falhou. */
  problem: string | null
  author: { name: string; email: string } | null
  /** O que há no repositório e o SentinelQA não trata. */
  notes: string[]
  /** O que está sendo feito agora. */
  working: string | null
  joining: Joining | null
}

export interface Change extends ItemChange {
  /** Outras mudanças que precisam ir na mesma versão. */
  needs: string[]
  /** Número do teste neste computador. */
  test?: number
}

export interface Discarded {
  id: string
  at: string
  branch: string
  names: string[]
}

export interface TestVersion extends Commit {
  lines: string[]
}
export interface TestLineage {
  /** Há mudança que ainda não foi salva em uma versão. */
  unsaved: string[]
  versions: TestVersion[]
  branches: { name: string; state: 'igual' | 'diferente' | 'nao-existe' }[]
  origin: { id: number | null; name: string } | null
  copies: { id: number; name: string }[]
}

/** O que será publicado ao ligar o projeto a um repositório. */
export interface PublishPreview {
  url: string
  branch: string
  versions: number
  tests: string[]
  flows: string[]
  screens: string[]
  /** Arquivos que vão junto e que o aplicativo não criou. */
  others: string[]
  /** Mudanças fora de uma versão, que ficam de fora do envio. */
  unsaved: number
}

/** Texto do botão que recebe e envia. */
export function syncLabel({ ahead, behind }: Pick<VersionsView, 'ahead' | 'behind'>): string {
  if (ahead && behind) return `Receber ${behind} e enviar ${ahead}`
  return ahead ? `Enviar ${ahead}` : behind ? `Receber ${behind}` : 'Tudo em dia'
}

/** Resumo do estado, para a barra lateral. */
export function versionsSummary({ state, changes, ahead, behind, remote, joining, working }: VersionsView): string {
  if (state === 'sem-git') return 'Falta instalar o Git'
  if (state === 'sem-repositorio') return 'Ainda sem versões'
  if (state !== 'pronto') return 'Precisa de atenção'
  if (joining) return `Juntando com ${joining.from}`
  if (working) return working
  const parts = [changes && `${changes} a salvar`, ahead && `${ahead} a enviar`, behind && `${behind} a receber`].filter(Boolean)
  return parts.length ? parts.join(', ') : remote ? 'Tudo em dia' : 'Só neste computador'
}

/** `https://github.com/dono/nome`, com ou sem .git, ou a forma do SSH. */
export function githubOf(url: string): string | null {
  const match = /^(?:https?:\/\/(?:[^/@]+@)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/])([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(
    url.trim(),
  )
  return match ? `${match[1]}/${match[2]}` : null
}

export const pullRequestUrl = (github: string, target: string, branch: string): string =>
  `https://github.com/${github}/compare/${encodeURIComponent(target)}...${encodeURIComponent(branch)}?expand=1`

const TRUNKS = ['main', 'master']
const SHARED = ['homolog', 'homologacao', 'staging', 'release', 'development', 'dev', 'develop']

export interface GraphCommit {
  sha: string
  parents: string[]
  at: number
}

/** Quantos bits estão ligados. */
function ones(word: number): number {
  let left = word - ((word >>> 1) & 0x55555555)
  left = (left & 0x33333333) + ((left >>> 2) & 0x33333333)
  return Math.imul((left + (left >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24
}

/**
 * Qual branch nasceu de qual. O Git não guarda isso: sem registro, vale a branch mais antiga
 * de que esta se separou por último.
 */
export function branchTree(
  commits: GraphCommit[],
  branches: { name: string; tip: string }[],
  recorded: Map<string, string>,
  sent: Set<string>,
  trunk?: string,
): Pick<BranchView, 'name' | 'parent' | 'sure' | 'ahead' | 'behind' | 'forkAt' | 'commits'>[] {
  const at = new Map(commits.map((commit, index) => [commit.sha, index]))
  const above = commits.map(({ parents: list }) => list.flatMap((sha) => at.get(sha) ?? []))
  // Um bit por versão: com centenas de branches, cada par é comparado de 32 em 32.
  const has = (set: Uint32Array, index: number) => ((set[index >>> 5]! >>> (index & 31)) & 1) === 1
  const reach = new Map(
    branches.map(({ name, tip }) => {
      const seen = new Uint32Array((commits.length >>> 5) + 1)
      const waiting = [at.get(tip) ?? -1]
      while (waiting.length) {
        const index = waiting.pop()!
        if (index < 0 || has(seen, index)) continue
        seen[index >>> 5]! |= 1 << (index & 31)
        waiting.push(...above[index]!)
      }
      return [name, seen] as const
    }),
  )
  const own = (name: string, other: string) => {
    const [mine, theirs] = [reach.get(name)!, reach.get(other)!]
    let total = 0
    for (let word = 0; word < mine.length; word++) total += ones(mine[word]! & ~theirs[word]!)
    return total
  }
  const related = (a: string, b: string) => {
    const [mine, theirs] = [reach.get(a)!, reach.get(b)!]
    return mine.some((word, index) => (word & theirs[index]!) !== 0)
  }
  const main = branches.find(({ name }) => name === trunk) ?? branches.find(({ name }) => TRUNKS.includes(name)) ?? null
  const rank = (name: string) =>
    name === main?.name ? 0 : TRUNKS.includes(name) ? 1 : SHARED.includes(name) || name.startsWith('release/') ? 2 : 3
  const born = new Map(
    branches.map(({ name, tip }) => {
      const base = main && name !== main.name ? reach.get(main.name)! : null
      let first = Infinity
      const mine = reach.get(name)!
      commits.forEach((commit, index) => {
        if (has(mine, index) && !(base && has(base, index))) first = Math.min(first, commit.at)
      })
      return [name, Number.isFinite(first) ? first : (commits[at.get(tip) ?? -1]?.at ?? 0)] as const
    }),
  )
  const order = [...branches].sort(
    (a, b) => rank(a.name) - rank(b.name) || born.get(a.name)! - born.get(b.name)! || (a.name < b.name ? -1 : 1),
  )
  const parents = new Map<string, { parent: string; sure: boolean }>()
  const descends = (name: string, from: string): boolean => {
    for (let next: string | undefined = name, steps = 0; next && steps <= branches.length; steps++, next = parents.get(next)?.parent)
      if (next === from) return true
    return false
  }
  for (const { name } of order) {
    const parent = recorded.get(name)
    if (parent && reach.has(parent) && !descends(parent, name)) parents.set(name, { parent, sure: true })
  }
  order.forEach(({ name }, position) => {
    if (parents.has(name) || name === main?.name) return
    let best: { parent: string; distance: number } | null = null
    for (const { name: other } of order.slice(0, position)) {
      if (descends(other, name) || !related(name, other)) continue
      const distance = own(name, other)
      // Empate entre a principal e a de desenvolvimento: as duas estão iguais, e o trabalho costuma sair da segunda.
      if (!best || distance < best.distance || (distance === best.distance && rank(other) < 3)) best = { parent: other, distance }
    }
    if (best) parents.set(name, { parent: best.parent, sure: false })
  })
  return branches.map(({ name, tip }) => {
    const link = parents.get(name) ?? null
    const base = link && reach.get(link.parent)!
    const line: GraphCommit[] = []
    let next = at.get(tip)
    while (next !== undefined && line.length < 40 && !(base && has(base, next))) {
      line.push(commits[next]!)
      next = at.get(commits[next]!.parents[0] ?? '')
    }
    return {
      name,
      parent: link?.parent ?? null,
      sure: link?.sure ?? false,
      ahead: link ? own(name, link.parent) : 0,
      behind: link ? own(link.parent, name) : 0,
      forkAt: link && next !== undefined ? new Date(commits[next]!.at * 1000).toISOString() : null,
      commits: line.reverse().map(({ sha, at: when }) => ({ sha, at: new Date(when * 1000).toISOString(), sent: sent.has(sha) })),
    }
  })
}

/** Uma chave que não deveria estar em um arquivo, com o nome de cada tipo. */
const SECRETS: [string, RegExp][] = [
  ['uma chave privada', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/],
  ['um token do GitHub', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})/],
  ['um token do GitLab', /\bglpat-[\w-]{20,}/],
  ['uma chave da AWS', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['uma chave do Google', /\bAIza[\w-]{35}/],
  ['um token do Slack', /\bxox[abeoprs]-[\w-]{10,}/],
  ['uma chave de IA', /\bsk-(?:ant-|proj-)?[\w-]{32,}/],
  ['uma chave do Stripe', /\b[rs]k_live_[0-9A-Za-z]{20,}/],
  ['um token do npm', /\bnpm_[A-Za-z0-9]{36}\b/],
  ['um token de API do Atlassian', /\bATATT3[\w=-]{20,}/],
  ['um token JWT', /\beyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,}/],
  ['um endereço com senha', /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@"'<>]+:[^\s/@"'<>]+@/i],
]
/** O primeiro segredo reconhecido em um texto, sem o valor, com a linha em que está. */
export function secretIn(text: string): { what: string; line: number } | null {
  for (const [what, pattern] of SECRETS) {
    const at = text.search(pattern)
    if (at >= 0) return { what, line: text.slice(0, at).split('\n').length }
  }
  return null
}
/** Arquivos que guardam segredo pelo próprio nome. */
export function secretFile(file: string): string | null {
  const name = file.split('/').at(-1)!.toLowerCase()
  if (/^\.env(?!\.(?:example|exemplo|sample)$)/.test(name)) return 'é um arquivo de senhas'
  if (/\.(pem|pfx|p12|key|keystore|jks)$/.test(name) || /^id_(rsa|ed25519|ecdsa)$/.test(name)) return 'é uma chave ou um certificado'
  if (file.startsWith('.auth/') || file.includes('/.auth/')) return 'guarda uma sessão de login'
  return null
}
