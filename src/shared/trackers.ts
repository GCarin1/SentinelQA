/** Ferramentas em que o bug vira um item, com endereço próprio. */
export type TrackerId = 'jira' | 'businessmap'

export const TRACKER_NAME: Record<TrackerId, string> = { jira: 'Jira', businessmap: 'Businessmap' }

export interface JiraSettings {
  site: string
  email: string
  project: string
  issueType: string
}

export interface BusinessmapSettings {
  site: string
  board: string
  column: string
  lane: string
}

/** Item criado em outra ferramenta a partir do bug. */
export interface BugLink {
  target: TrackerId
  label: string
  url: string
  createdAt: string
  /** Como o item estava lá na última consulta. */
  state?: LinkState
}

export interface LinkState {
  /** Nome do status no Jira ou da coluna no Businessmap. */
  name: string
  done: boolean
  /** A pessoa viu que foi concluído lá e deixou o bug aberto aqui. */
  kept?: boolean
}

/** O bug continua aberto aqui, mas o item mais recente dele já foi concluído na outra ferramenta. */
export const doneThere = ({ status, links, items = [] }: { status: string; links: BugLink[]; items?: { links: string[] }[] }): boolean => {
  if (status !== 'aberto') return false
  // Cada relato reunido no bug tem o próprio item lá: falta um, falta o bug.
  const theirs = new Set(items.flatMap((item) => item.links))
  const reports = [links.filter(({ url }) => !theirs.has(url)), ...items.map((item) => links.filter(({ url }) => item.links.includes(url)))]
  const states = reports.flatMap((own) => own.findLast((link) => link.state)?.state ?? [])
  return states.length > 0 && states.every(({ done }) => done) && states.some(({ kept }) => !kept)
}

export interface Place {
  id: string
  label: string
  workflow: string
}

/** Colunas e raias em que um cartão pode ser criado. */
export interface BoardPlaces {
  columns: Place[]
  lanes: Place[]
}
