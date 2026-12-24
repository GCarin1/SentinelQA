import { CLEANUPS } from './preferences'

/** O que a limpeza alcança. Testes, bugs, telas aprovadas e gastos não estão aqui de propósito. */
export const STORAGE_KINDS = ['videos', 'telas', 'historico'] as const
export type StorageKind = (typeof STORAGE_KINDS)[number]

export interface Amount {
  count: number
  bytes: number
}

export interface StorageView extends Record<StorageKind, Amount> {
  total: number
  /** Capturas dos bugs, que saem com o bug. */
  bugs: number
  /** Zero quando o emulador não está instalado. */
  emulator: number
  others: number
}

export interface Cleaned extends Amount {
  /** Arquivos abertos em outro programa, que ficaram. */
  busy: number
}

/** O que a limpeza automática apagaria agora com um prazo. */
export type CleanupPreview = Record<StorageKind, Amount>

/** Antes de quando tudo sai com este prazo, ou null quando ele não apaga nada. */
export function cleanupLimit(days: number, now = new Date()): Date | null {
  if (!days || !(CLEANUPS as readonly number[]).includes(days)) return null
  return new Date(now.getTime() - days * 24 * 60 * 60_000)
}

const UNITS = ['bytes', 'KB', 'MB', 'GB', 'TB']
export function fileSize(bytes: number): string {
  let [value, unit] = [bytes, 0]
  while (Math.round(value) >= 1024 && unit < UNITS.length - 1) [value, unit] = [value / 1024, unit + 1]
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: unit > 0 && value < 10 ? 1 : 0 })} ${UNITS[unit]}`
}

const total = (count: number, one: string, many: string) => `${count.toLocaleString('pt-BR')} ${count === 1 ? one : many}`
export const videosText = (count: number): string => total(count, 'vídeo', 'vídeos')
export const screensText = (count: number): string => total(count, 'tela', 'telas')
export const imagesText = (count: number): string => total(count, 'imagem', 'imagens')
export const runsText = (count: number): string => total(count, 'execução', 'execuções')

/** Junta com vírgulas e "e" só o que existe. */
export function previewText({ videos, telas, historico }: CleanupPreview): string {
  const parts = [videos.count && videosText(videos.count), telas.count && screensText(telas.count), historico.count && runsText(historico.count)].filter((part) => typeof part === 'string')
  const bytes = videos.bytes + telas.bytes + historico.bytes
  const one = videos.count + telas.count + historico.count === 1
  return `Agora ${one ? 'sai' : 'saem'} ${new Intl.ListFormat('pt-BR').format(parts)}, ${fileSize(bytes)}. Depois, a limpeza é diária.`
}

// ---- Senhas sem uso ----

export interface UnusedSecret {
  /** Onde ela está no cofre. Não é o valor. */
  key: string
  label: string
}

export interface KnownProject {
  id: string
  name: string
  /** Senhas que o projeto usa. Null quando ele não pôde ser lido por inteiro: todas contam como em uso. */
  used: Set<string> | null
}

/**
 * Senhas que nenhum projeto conhecido usa. Com `blind`, há um projeto que não pôde ser lido e ninguém sabe qual é:
 * as de projetos desconhecidos ficam de fora, porque podem ser dele.
 */
export function unusedSecrets(keys: string[], projects: KnownProject[], blind: boolean): UnusedSecret[] {
  return keys.flatMap((key) => {
    const own = projects.filter(({ id }) => key.startsWith(`${id}/`))
    if (own.some(({ id, used }) => !used || used.has(key.slice(id.length + 1)))) return []
    if (!own.length && blind) return []
    const rest = key.slice((own[0]?.id.length ?? key.indexOf('/')) + 1)
    // Sem ambiente, a chave começa pela barra.
    const at = rest.indexOf('/')
    const [environment, name] = [rest.slice(0, at).replaceAll('%2F', '/').replaceAll('%25', '%'), rest.slice(at + 1)]
    return [{ key, label: `${own[0] ? `Projeto ${own[0].name}` : 'Projeto não encontrado'}: ${name}${environment && `, em ${environment}`}` }]
  })
}
