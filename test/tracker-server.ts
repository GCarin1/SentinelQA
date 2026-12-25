import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

interface Call {
  method: string
  path: string
  headers: Record<string, string>
  body: Buffer
}

const column = (name: string, section: number, parent_column_id = 0, workflow_id = 1) => ({ name, section, parent_column_id, workflow_id })
const TOKEN = `Basic ${Buffer.from('ana@empresa.com:token-jira').toString('base64')}`

/** Jira e Businessmap falsos, com os caminhos, cabeçalhos e respostas das especificações públicas. */
export class TrackerServer {
  calls: Call[] = []
  failAttachments = false
  /** Status de cada item do Jira e lugar de cada cartão. */
  issues: Record<string, { name: string; category: string; key?: string }> = {}
  cards: Record<string, { column_id: number; section: number; state?: string }> = {}
  origin = ''
  private server!: Server

  async start(): Promise<void> {
    this.server = createServer((request, response) => {
      const chunks: Buffer[] = []
      request.on('data', (chunk) => chunks.push(chunk))
      request.on('end', () => {
        const call = { method: request.method!, path: request.url!, headers: request.headers as Record<string, string>, body: Buffer.concat(chunks) }
        this.calls.push(call)
        const [status, body] = call.path.startsWith('/rest/') ? this.jira(call) : this.businessmap(call)
        response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
      })
    })
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve))
    this.origin = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`
  }

  stop(): void {
    this.server?.closeAllConnections()
    this.server?.close()
  }

  last(path: string): Call {
    return this.calls.findLast((call) => call.path.startsWith(path))!
  }

  private jira({ method, path, headers, body }: Call): [number, unknown] {
    const known = headers['authorization'] === TOKEN
    // Como o Jira real: a busca de projetos não acusa credencial errada, só devolve vazio.
    if (path.startsWith('/rest/api/3/project/search')) {
      const start = Number(new URLSearchParams(path.split('?')[1]).get('startAt'))
      if (!known) return [200, { isLast: true, values: [] }]
      return start === 0
        ? [200, { isLast: false, values: [{ key: 'LOJA', name: 'Loja' }] }]
        : [200, { isLast: true, values: [{ key: 'QA', name: 'Qualidade' }] }]
    }
    if (!known) return [401, { errorMessages: ['Client must be authenticated'] }]
    if (path === '/rest/api/3/myself') return [200, { accountId: '1' }]
    if (path.startsWith('/rest/api/3/issue/createmeta/')) {
      return [200, { issueTypes: [{ id: '1', name: 'Tarefa', subtask: false }, { id: '2', name: 'Bug', subtask: false }, { id: '3', name: 'Subtarefa', subtask: true }] }]
    }
    if (path === '/rest/api/3/issue' && method === 'POST') {
      const { fields } = JSON.parse(body.toString())
      if (fields.project.key === 'LOJA') return [400, { errorMessages: [], errors: { squad: 'Informe o squad.' } }]
      return [201, { id: '10', key: 'QA-12', self: `${this.origin}/rest/api/3/issue/10` }]
    }
    const issue = (key: string) => {
      const { name, category, key: moved = key } = this.issues[key]!
      return { id: '10', key: moved, fields: { status: { name, statusCategory: { key: category } } } }
    }
    if (path === '/rest/api/3/issue/bulkfetch') {
      const { issueIdsOrKeys, fields } = JSON.parse(body.toString())
      if (String(fields) !== 'status') return [400, { errorMessages: ['Campo inesperado.'] }]
      return [200, { issues: issueIdsOrKeys.filter((key: string) => this.issues[key]).map(issue), issueErrors: [] }]
    }
    const single = /^\/rest\/api\/3\/issue\/([\w-]+)\?fields=status$/.exec(path)?.[1]
    if (single && this.issues[single]) return [200, issue(single)]
    if (path.endsWith('/attachments')) {
      if (headers['x-atlassian-token'] !== 'no-check') return [403, { errorMessages: ['XSRF check failed'] }]
      return this.failAttachments ? [413, { errorMessages: ['Arquivo grande demais.'] }] : [200, [{ id: '1' }]]
    }
    return [404, { errorMessages: ['Não encontrado'] }]
  }

  private businessmap({ method, path, headers }: Call): [number, unknown] {
    if (headers['apikey'] !== 'chave-bm') return [401, { error: { code: 'AU01', message: 'Invalid API key.' } }]
    if (path.startsWith('/api/v2/boards?')) return [200, { data: [{ board_id: 6, name: 'Defeitos' }] }]
    if (path === '/api/v2/boards/6/currentStructure') {
      return [200, { data: {
        workflows: { 1: { name: 'Cartões', is_enabled: 1 }, 2: { name: 'Iniciativas', is_enabled: 0 } },
        lanes: { 21: { name: 'Raia padrão', workflow_id: 1 }, 22: { name: 'Portfólio', workflow_id: 2 } },
        columns: {
          11: column('Backlog', 1), 12: column('A fazer', 2), 13: column('Triagem', 2, 12), 14: column('Pronto', 2, 12),
          15: column('Concluído', 4), 16: column('Arquivo', 5), 17: column('Ideias', 1, 0, 2),
        },
      } }]
    }
    if (path === '/api/v2/cards' && method === 'POST') return [200, { data: [{ card_id: 77, board_id: 6 }] }]
    if (path.startsWith('/api/v2/cards?')) {
      const query = new URLSearchParams(path.split('?')[1])
      const data = query.get('card_ids')!.split(',').filter((id) => this.cards[id] && (this.cards[id].state ?? 'active') === query.get('state'))
      return [200, { data: { pagination: { all_pages: 1, current_page: 1, results_per_page: 200 }, data: data.map((id) => ({ card_id: Number(id), board_id: 6, ...this.cards[id] })) } }]
    }
    return [404, { error: { code: 'NF01', message: 'Not found' } }]
  }
}
