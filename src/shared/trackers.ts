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
export const doneThere = (bug: { status: string; links: BugLink[] }): boolean => {
  const state = bug.links.findLast((link) => link.state)?.state
  return bug.status === 'aberto' && Boolean(state?.done && !state.kept)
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
