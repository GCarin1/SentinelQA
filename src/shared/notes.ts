import { compareVersions, isTestVersion, wantsTests, type Release, type UpdateChannel } from './version'

/** Uma mudança descrita nas notas de uma versão. */
export interface NoteItem {
  /** Parte do aplicativo que mudou, ou vazio. */
  area: string
  title: string
  /** Explicação em Markdown simples, ou vazio. */
  text: string
}

export interface VersionNotes {
  version: string
  /** Data ISO da publicação. */
  date: string
  /** Mais nova que a instalada: ainda dá para baixar. */
  fresh: boolean
  current: boolean
  sections: { title: string; items: NoteItem[] }[]
}

export type PublishedRelease = Release & { body: string | null; published_at: string }

/** Ficam só no GitHub: não mudam nada para quem usa o aplicativo. */
const INTERNAL = new Set(['Mudanças internas', 'Build e publicação', 'Documentação'])

/** Os commits usam o nome sem acento. */
const AREAS: Record<string, string> = {
  versoes: 'Versões', seguranca: 'Segurança', evidencias: 'Evidências', atualizacao: 'Atualização', distribuicao: 'Instalação', configuracoes: 'Configurações',
  conexoes: 'Conexões', ide: 'IDE', api: 'API', ia: 'IA', mac: 'Mac', observabilidade: 'Observabilidade', acessibilidade: 'Acessibilidade',
}
const areaOf = (scope: string) => AREAS[scope] ?? scope.charAt(0).toUpperCase() + scope.slice(1)

/** O texto dos commits quebra a linha a cada 72 letras, no meio da frase. */
const unwrap = (text: string) => (text.includes('```') ? text : text.replace(/([^\n])\n(?!\n|\s*(?:[-*#]|\d+[.)])\s)\s*/g, '$1 '))

/** Lê as notas que scripts/release.mjs escreve. O que vem depois de "Como instalar" não descreve mudanças. */
export function readNotes(body: string): VersionNotes['sections'] {
  const sections: VersionNotes['sections'] = []
  const [changes = ''] = body.replace(/\r/g, '').split(/^## Como instalar$/m)
  for (const line of changes.split('\n')) {
    const heading = /^## (.+)$/.exec(line)?.[1]
    if (heading) {
      sections.push({ title: heading, items: [] })
      continue
    }
    const items = sections.at(-1)?.items
    if (!items) continue
    const item = /^- (?:\*\*([^*:]+):\*\* )?(.+?)(?: \(\[[0-9a-f]{7,}\]\([^)]*\)\))?$/.exec(line)
    if (item) items.push({ area: item[1] ? areaOf(item[1]) : '', title: item[2]!.charAt(0).toUpperCase() + item[2]!.slice(1), text: '' })
    else if (items.length) items.at(-1)!.text += `${line.replace(/^ {2}/, '')}\n`
  }
  for (const { items } of sections) for (const item of items) item.text = unwrap(item.text.trim())
  return sections.filter(({ title, items }) => items.length && !INTERNAL.has(title))
}

const OLDER = 10

/** As versões que a pessoa pode baixar, a instalada e as anteriores a ela, da mais nova para a mais antiga. */
export function versionNotes(releases: PublishedRelease[], current: string, channel: UpdateChannel, fileOf: (version: string) => string): VersionNotes[] {
  const tests = wantsTests(channel, current)
  const all = releases
    .map((release) => ({ ...release, version: release.tag_name.replace(/^v/, '') }))
    .filter(({ version, draft }) => !draft && compareVersions(version, '0.0.0-0') > 0 && (version === current || tests || !isTestVersion(version)))
    .map(({ version, body, published_at, assets }) => ({
      version,
      date: published_at,
      fresh: compareVersions(version, current) > 0,
      current: version === current,
      sections: readNotes(body ?? ''),
      usable: assets.some(({ name }) => name === fileOf(version)),
    }))
    .filter(({ fresh, usable }) => !fresh || usable)
    .sort((a, b) => compareVersions(b.version, a.version))
    .map(({ usable: _usable, ...notes }) => notes)
  return [...all.filter(({ fresh }) => fresh), ...all.filter(({ fresh }) => !fresh).slice(0, OLDER)]
}
