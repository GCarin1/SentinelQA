/** Que versões o aplicativo oferece. Vazio segue a instalada: quem está em um beta continua recebendo betas. */
export type UpdateChannel = '' | 'estavel' | 'beta'

/** O que interessa de uma release do GitHub. */
export interface Release {
  tag_name: string
  draft: boolean
  assets: { name: string }[]
}

type Version = { numbers: number[]; pre: string[] }

function parse(text: string): Version | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([\da-z.-]+))?$/i.exec(text)
  return match && { numbers: match.slice(1, 4).map(Number), pre: match[4]?.split('.') ?? [] }
}

/** Compara como o SemVer: beta.10 vem depois de beta.9, e a estável depois dos betas dela. */
export function compareVersions(a: string, b: string): number {
  const [left, right] = [parse(a), parse(b)]
  if (!left || !right) return left ? 1 : right ? -1 : 0
  for (const [index, number] of left.numbers.entries()) if (number !== right.numbers[index]) return number - right.numbers[index]!
  if (!left.pre.length || !right.pre.length) return right.pre.length - left.pre.length
  for (let index = 0; index < Math.max(left.pre.length, right.pre.length); index++) {
    const [one, other] = [left.pre[index], right.pre[index]]
    if (one === undefined || other === undefined) return one === undefined ? -1 : 1
    if (one === other) continue
    const numbers = [one, other].map((part) => /^\d+$/.test(part))
    if (numbers[0] && numbers[1]) return Number(one) - Number(other)
    if (numbers[0] !== numbers[1]) return numbers[0] ? -1 : 1
    return one < other ? -1 : 1
  }
  return 0
}

export const isTestVersion = (version: string): boolean => version.includes('-')

export const wantsTests = (channel: UpdateChannel, current: string): boolean => (channel ? channel === 'beta' : isTestVersion(current))

/** Pacote do Mac que o aplicativo baixa para se atualizar. */
export const macPackage = (version: string, arch: string): string => `SentinelQA-${version}-mac-${arch}.zip`

/** Arquivo que uma release precisa ter para servir a este computador. */
export const updateFile =
  (platform: string, arch: string) =>
  (version: string): string =>
    platform === 'darwin' ? macPackage(version, arch) : 'latest.yml'

/** A versão mais nova que a instalada, em qualquer ordem da lista, ou null. Uma release sem o instalador deste sistema não conta. */
export function newestVersion(releases: Release[], current: string, channel: UpdateChannel, fileOf: (version: string) => string = () => 'latest.yml'): string | null {
  const versions = releases
    .map(({ tag_name, draft, assets }) => ({ version: tag_name.replace(/^v/, ''), draft, assets }))
    .filter(({ version, draft, assets }) => !draft && assets.some(({ name }) => name === fileOf(version)))
    .map(({ version }) => version)
    .filter((version) => parse(version) && (wantsTests(channel, current) || !isTestVersion(version)) && compareVersions(version, current) > 0)
  return versions.sort(compareVersions).at(-1) ?? null
}
