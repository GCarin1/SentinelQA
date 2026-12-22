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
