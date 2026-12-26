import { fitBlocks, parseMarkdown, toAdf, toHtml } from '../shared/blocks'
import { bugReport, bugToMarkdown } from '../shared/markdown'
import { allImages } from '../shared/bug-merge'
import { TRACKER_NAME, type BoardPlaces, type BugLink, type LinkState, type TrackerId } from '../shared/trackers'
import type { Bug, ModelOption, Settings, Severity } from '../shared/types'
import { secureBase, siteOrigin } from './http'

const TIMEOUT = 30_000
/** O campo de descrição do Jira aceita 32.767 caracteres. */
const DESCRIPTION_LIMIT = 28_000
/** No Businessmap, 1 é a prioridade crítica e 4 a baixa. */
const PRIORITY: Record<Severity, number> = { critica: 1, alta: 2, media: 3, baixa: 4 }
/** Seções de quem já terminou: Done e Archive. */
const DONE_SECTIONS = [4, 5]
const NOT_FOUND: LinkState = { name: 'Não encontrado', done: false }
/** Itens pedidos de uma vez. O Jira aceita 100 em qualquer situação. */
const BATCH = 100
/** Seções do quadro em que um cartão novo faz sentido: Backlog, Requested e In Progress. */
const OPEN_SECTIONS = [1, 2, 3]

export interface TrackerAccess {
  key(id: TrackerId): string | null
  settings(): Settings
  image(bugId: number, name: string): Uint8Array
  fetch: (url: string, init?: RequestInit) => Promise<Response>
}

type Json = Record<string, any>

export interface Sent {
  link: BugLink
  /** O item existe, mas algo ficou de fora. */
  warning: string | null
}

export class Trackers {
  constructor(private access: TrackerAccess) {}

  private async call(id: TrackerId, path: string, body?: unknown, reading = !body): Promise<Json> {
    const again = reading ? '' : ' Confira se o item foi criado antes de repetir.'
    const name = TRACKER_NAME[id]
    const { site } = this.access.settings()[id]
    const key = this.access.key(id)
    if (!site || !key) throw new Error(`Informe o site e a chave do ${name} em Configurações.`)
    const url = secureBase(siteOrigin(site), true) + path
    const form = body instanceof FormData
    const headers: Record<string, string> = { Accept: 'application/json', ...(body && !form ? { 'Content-Type': 'application/json' } : {}) }
    if (id === 'jira') {
      headers['Authorization'] = `Basic ${Buffer.from(`${this.access.settings().jira.email}:${key}`).toString('base64')}`
      headers['X-Atlassian-Token'] = 'no-check'
    } else headers['apikey'] = key

    let response: Response
    try {
      response = await this.access.fetch(url, {
        method: body ? 'POST' : 'GET',
        headers,
        ...(body ? { body: form ? body : JSON.stringify(body) } : {}),
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT),
      })
    } catch (error) {
      if ((error as Error).name === 'TimeoutError') throw new Error(`O ${name} demorou demais para responder.${again}`)
      throw new Error(`Não foi possível conectar a ${siteOrigin(site)}. Confira o endereço e a internet.`)
    }
    const text = await response.text().catch(() => {
      throw new Error(`A conexão com o ${name} caiu no meio da resposta.${again}`)
    })
    let json: Json | null = null
    try {
      json = JSON.parse(text)
    } catch {
      // Tratado abaixo, junto com o status.
    }
    if (response.status === 401) throw new Error(`O ${name} recusou ${id === 'jira' ? 'o e-mail ou o token' : 'a chave'}. Confira em Configurações.`)
    if (!response.ok) {
      const textsIn = (value: unknown): string[] => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(textsIn) : [])
      const reasons = [json?.['errorMessages'], json?.['errors'], json?.['error']?.message ?? json?.['error']].flatMap(textsIn)
      const reason = reasons.join(' ').slice(0, 400) || `status ${response.status}`
      const text = `O ${name} não aceitou o pedido: ${reason}${response.status === 403 ? ' Confira as permissões da sua conta.' : ''}`
      throw Object.assign(new Error(text), { status: response.status })
    }
    if (json === null || typeof json !== 'object') throw new Error(`O ${name} não respondeu no formato esperado. Confira o endereço do site.`)
    return json
  }

  /** Uma lista da resposta. Um site que não é o esperado responde outra coisa. */
  private list(id: TrackerId, value: unknown): Json[] {
    if (!Array.isArray(value)) throw new Error(`O ${id === 'jira' ? 'Jira' : 'Businessmap'} não respondeu no formato esperado. Confira o endereço do site.`)
    return value as Json[]
  }

  // ---- Jira ----

  async jiraProjects(): Promise<ModelOption[]> {
    // Com credencial errada a busca responde uma lista vazia, sem erro. Este pedido acusa a falha.
    await this.call('jira', '/rest/api/3/myself')
    const found: ModelOption[] = []
    for (;;) {
      const page = await this.call('jira', `/rest/api/3/project/search?action=create&orderBy=name&maxResults=50&startAt=${found.length}`)
      const values = this.list('jira', page['values'])
      found.push(...values.map(({ key, name }) => ({ id: String(key), label: `${name} (${key})` })))
      if (page['isLast'] !== false || !values.length) return found
    }
  }

  async jiraTypes(project: string): Promise<ModelOption[]> {
    const page = await this.call('jira', `/rest/api/3/issue/createmeta/${encodeURIComponent(project)}/issuetypes?maxResults=100`)
    return this.list('jira', page['issueTypes']).filter(({ subtask }) => !subtask).map(({ id, name }) => ({ id: String(id), label: String(name) }))
  }

  private async sendToJira(bug: Bug, mask: boolean): Promise<Sent> {
    const { site, project, issueType } = this.access.settings().jira
    if (!project || !issueType) throw new Error('Escolha o projeto e o tipo de item do Jira em Configurações.')
    const { title, body } = bugReport(bug, mask)
    const blocks = fitBlocks(parseMarkdown(body), DESCRIPTION_LIMIT, 'Conteúdo cortado para caber aqui. O relato completo está no anexo bug.md.')
    const issue = await this.call('jira', '/rest/api/3/issue', {
      fields: { project: { key: project }, issuetype: { id: issueType }, summary: title.slice(0, 255), description: toAdf(blocks) },
    })
    if (typeof issue['key'] !== 'string' || !issue['key']) throw new Error('O Jira não informou o número do item. Confira no projeto antes de repetir.')
    const key = issue['key']
    const link = this.link('jira', key, `${siteOrigin(site)}/browse/${encodeURIComponent(key)}`)
    try {
      const form = new FormData()
      form.append('file', new Blob([bugToMarkdown(bug, mask)], { type: 'text/markdown' }), 'bug.md')
      for (const { name } of allImages(bug)) {
        form.append('file', new Blob([new Uint8Array(this.access.image(bug.id, name))], { type: 'image/png' }), name)
      }
      await this.call('jira', `/rest/api/3/issue/${encodeURIComponent(key)}/attachments`, form)
      return { link, warning: null }
    } catch (error) {
      // O item já existe: perder o endereço dele levaria a um duplicado.
      return { link, warning: `Os anexos não foram enviados. ${(error as Error).message}` }
    }
  }

  // ---- Businessmap ----

  async boards(): Promise<ModelOption[]> {
    const { data } = await this.call('businessmap', '/api/v2/boards?is_archived=0')
    return this.list('businessmap', data).map(({ board_id, name }) => ({ id: String(board_id), label: String(name) }))
  }

  async boardPlaces(board: string): Promise<BoardPlaces> {
    const { data } = await this.call('businessmap', `/api/v2/boards/${encodeURIComponent(board)}/currentStructure`)
    const workflows = data['workflows'] as Record<string, Json>
    const parents = new Set(Object.values(data['columns'] as Record<string, Json>).map((column) => String(column['parent_column_id'])))
    const place = ([id, item]: [string, Json]) => ({ id, label: String(item['name']), workflow: String(item['workflow_id']) })
    const active = ([, item]: [string, Json]) => workflows[item['workflow_id']]?.['is_enabled'] !== 0
    const entries = (name: string) => Object.entries(data[name] as Record<string, Json>).filter(active)
    const several = new Set(entries('columns').map(([, item]) => item['workflow_id'])).size > 1
    return {
      columns: entries('columns')
        // Uma coluna dividida só recebe cartões nas partes dela.
        .filter(([id, item]) => !parents.has(id) && OPEN_SECTIONS.includes(item['section']))
        .map((entry) => {
          const column = place(entry)
          return several ? { ...column, label: `${workflows[column.workflow]?.['name']}: ${column.label}` } : column
        }),
      lanes: entries('lanes').map(place),
    }
  }

  private async sendToBusinessmap(bug: Bug, mask: boolean): Promise<Sent> {
    const { site, board, column, lane } = this.access.settings().businessmap
    if (!board || !column || !lane) throw new Error('Escolha o quadro, a coluna e a raia do Businessmap em Configurações.')
    const { title, body } = bugReport(bug, mask)
    const { data } = await this.call('businessmap', '/api/v2/cards', {
      column_id: Number(column),
      lane_id: Number(lane),
      title: title.slice(0, 255),
      description: toHtml(fitBlocks(parseMarkdown(body), DESCRIPTION_LIMIT, 'Conteúdo cortado para caber aqui. O relato completo está no SentinelQA.')),
      priority: PRIORITY[bug.severity],
    })
    const card = (Array.isArray(data) ? data[0] : data) as Json | undefined
    if (!card?.['card_id']) throw new Error('O Businessmap não informou o número do cartão. Confira no quadro antes de repetir.')
    return {
      link: this.link('businessmap', String(card['card_id']), `${siteOrigin(site)}/ctrl_board/${card['board_id'] ?? board}/cards/${card['card_id']}/details/`),
      warning: allImages(bug).length ? 'As capturas não foram: a API do Businessmap não recebe arquivos.' : null,
    }
  }

  send(target: TrackerId, bug: Bug, mask: boolean): Promise<Sent> {
    return target === 'jira' ? this.sendToJira(bug, mask) : this.sendToBusinessmap(bug, mask)
  }

  // ---- Status ----

  /** Como estão os itens já criados, pelo endereço. Só pergunta ao site configurado agora. */
  async states(target: TrackerId, links: BugLink[]): Promise<Map<string, LinkState>> {
    const { site } = this.access.settings()[target]
    const asked = site && this.access.key(target) ? links.filter((link) => link.target === target && link.url.startsWith(`${siteOrigin(site)}/`)) : []
    const labels = [...new Set(asked.map(({ label }) => label))]
    const found = new Map<string, LinkState>()
    for (let start = 0; start < labels.length; start += BATCH) {
      const batch = labels.slice(start, start + BATCH)
      const states = await (target === 'jira' ? this.jiraStates(batch) : this.cardStates(batch))
      for (const [label, state] of states) found.set(label, state)
    }
    return new Map(asked.map(({ url, label }) => [url, found.get(label) ?? NOT_FOUND]))
  }

  private async jiraStates(keys: string[]): Promise<Map<string, LinkState>> {
    const stateOf = (issue: Json): LinkState => {
      const status = issue['fields']?.status
      if (typeof status?.name !== 'string') throw new Error('O Jira não informou o status do item.')
      return { name: status.name, done: status.statusCategory?.key === 'done' }
    }
    const page = await this.call('jira', '/rest/api/3/issue/bulkfetch', { issueIdsOrKeys: keys, fields: ['status'] }, true)
    const found = new Map(this.list('jira', page['issues']).map((issue) => [String(issue['key']), stateOf(issue)]))
    // Um item que mudou de projeto responde com a chave nova: a antiga só vale sozinha.
    for (const key of keys.filter((item) => !found.has(item))) {
      try {
        found.set(key, stateOf(await this.call('jira', `/rest/api/3/issue/${encodeURIComponent(key)}?fields=status`)))
      } catch (error) {
        if ((error as { status?: number }).status !== 404) throw error
      }
    }
    return found
  }

  private async cardStates(ids: string[]): Promise<Map<string, LinkState>> {
    const found = new Map<string, LinkState>()
    const boards = new Map<string, Record<string, Json>>()
    for (const state of ['active', 'archived', 'discarded'] as const) {
      const wanted = ids.filter((id) => !found.has(id) && /^\d+$/.test(id))
      if (!wanted.length) break
      const { data } = await this.call('businessmap', `/api/v2/cards?card_ids=${wanted.join(',')}&state=${state}&fields=card_id,board_id,column_id,section`)
      for (const card of this.list('businessmap', data?.data)) {
        const board = String(card['board_id'])
        if (state === 'active' && !boards.has(board)) {
          const structure = await this.call('businessmap', `/api/v2/boards/${encodeURIComponent(board)}/currentStructure`)
          boards.set(board, structure['data']?.columns ?? {})
        }
        found.set(
          String(card['card_id']),
          state === 'archived' ? { name: 'Arquivado', done: true }
          : state === 'discarded' ? { name: 'Descartado', done: false }
          : { name: String(boards.get(board)![card['column_id']]?.['name'] ?? 'No quadro'), done: DONE_SECTIONS.includes(card['section']) },
        )
      }
    }
    return found
  }

  private link(target: TrackerId, label: string, url: string): BugLink {
    return { target, label, url, createdAt: new Date().toISOString() }
  }
}
