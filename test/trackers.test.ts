import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { exportToVault } from '../src/main/exporter'
import { Store } from '../src/main/store'
import { Trackers } from '../src/main/trackers'
import { fitBlocks, parseMarkdown, toAdf, toHtml } from '../src/shared/blocks'
import { doneThere } from '../src/shared/trackers'
import { DEFAULT_SETTINGS, type Settings } from '../src/shared/types'
import { bug, evidence, SECRETS } from './fixtures'
import { TrackerServer } from './tracker-server'

const server = new TrackerServer()
let settings: Settings
let keys: Record<string, string>
const PNG = Buffer.from('89504e470d0a1a0a', 'hex')
const trackers = new Trackers({
  key: (id) => keys[id] ?? null,
  settings: () => settings,
  image: () => PNG,
  fetch: (url, init) => fetch(url, init),
})

beforeAll(() => server.start())
afterAll(() => server.stop())
beforeEach(() => {
  server.calls = []
  server.failAttachments = false
  keys = { jira: 'token-jira', businessmap: 'chave-bm' }
  settings = {
    ...DEFAULT_SETTINGS,
    jira: { site: `${server.origin}/jira/software`, email: 'ana@empresa.com', project: 'QA', issueType: '2' },
    businessmap: { site: server.origin, board: '6', column: '13', lane: '21' },
  }
})

describe('Jira', () => {
  it('cria o item com os dados mascarados e anexa o relato e as capturas', async () => {
    const { link, warning } = await trackers.send('jira', bug, true)
    expect(warning).toBeNull()
    expect(link).toMatchObject({ target: 'jira', label: 'QA-12', url: `${server.origin}/browse/QA-12` })
    const { fields } = JSON.parse(server.calls.find(({ path }) => path === '/rest/api/3/issue')!.body.toString())
    expect(fields).toMatchObject({ project: { key: 'QA' }, issuetype: { id: '2' }, summary: 'Pagamento falha' })
    expect(fields.description).toMatchObject({ type: 'doc', version: 1 })
    const upload = server.last('/rest/api/3/issue/QA-12/attachments')
    expect(upload.headers['content-type']).toContain('multipart/form-data')
    expect(upload.body.includes(PNG)).toBe(true)
    expect(upload.body.toString()).toContain('name="file"; filename="bug.md"')
    for (const secret of SECRETS) {
      expect(JSON.stringify(fields)).not.toContain(secret)
      expect(upload.body.toString()).not.toContain(secret)
    }
  })

  it('guarda o endereço mesmo quando o anexo é recusado', async () => {
    server.failAttachments = true
    const { link, warning } = await trackers.send('jira', bug, true)
    expect(link.label).toBe('QA-12')
    expect(warning).toContain('Arquivo grande demais.')
  })

  it('lista todas as páginas de projetos e só os tipos que podem ser criados', async () => {
    expect((await trackers.jiraProjects()).map(({ id }) => id)).toEqual(['LOJA', 'QA'])
    expect((await trackers.jiraTypes('QA')).map(({ label }) => label)).toEqual(['Tarefa', 'Bug'])
  })

  it('credencial errada, campo obrigatório e falta de configuração viram motivo claro', async () => {
    keys['jira'] = 'errado'
    await expect(trackers.jiraProjects()).rejects.toThrow('recusou o e-mail ou o token')
    await expect(trackers.send('jira', bug, true)).rejects.toThrow('recusou o e-mail ou o token')
    keys['jira'] = 'token-jira'
    settings.jira.project = 'LOJA'
    await expect(trackers.send('jira', bug, true)).rejects.toThrow('Informe o squad.')
    settings.jira.project = ''
    await expect(trackers.send('jira', bug, true)).rejects.toThrow('Escolha o projeto')
  })

  it('não envia o token sem criptografia para outro computador', async () => {
    settings.jira.site = 'http://jira.empresa.local'
    await expect(trackers.jiraProjects()).rejects.toThrow('https')
    settings.jira.site = 'https://127.0.0.1:9'
    await expect(trackers.jiraProjects()).rejects.toThrow('Não foi possível conectar')
    expect(server.calls).toHaveLength(0)
  })
})

describe('Businessmap', () => {
  it('cria o cartão com prioridade e avisa que as capturas não foram', async () => {
    const { link, warning } = await trackers.send('businessmap', bug, true)
    expect(link).toMatchObject({ label: '77', url: `${server.origin}/ctrl_board/6/cards/77/details/` })
    expect(warning).toContain('não recebe arquivos')
    const card = JSON.parse(server.last('/api/v2/cards').body.toString())
    expect(card).toMatchObject({ column_id: 13, lane_id: 21, title: 'Pagamento falha', priority: 2 })
    for (const secret of SECRETS) expect(card.description).not.toContain(secret)
  })

  it('oferece só colunas em que um cartão pode nascer, em fluxos ativos', async () => {
    const { columns, lanes } = await trackers.boardPlaces('6')
    expect(columns.map(({ label }) => label)).toEqual(['Backlog', 'Triagem', 'Pronto'])
    expect(lanes.map(({ label }) => label)).toEqual(['Raia padrão'])
    keys['businessmap'] = 'errada'
    await expect(trackers.boards()).rejects.toThrow('recusou a chave')
  })
})

describe('conversão do relato', () => {
  const markdown = '### Passos\n1. Abrir **login**\n2. Usar `F5`\n\nLinha <b>um</b>\nlinha dois\n\n````json\n{"a": "```"}\n\n- não é lista\n````\n- item'

  it('preserva a estrutura no formato do Jira', () => {
    expect(toAdf(parseMarkdown(markdown))['content']).toEqual([
      { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Passos' }] },
      { type: 'orderedList', content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Abrir ' }, { type: 'text', text: 'login', marks: [{ type: 'strong' }] }] }] },
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Usar ' }, { type: 'text', text: 'F5', marks: [{ type: 'code' }] }] }] },
      ] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Linha <b>um</b>' }, { type: 'hardBreak' }, { type: 'text', text: 'linha dois' }] },
      { type: 'codeBlock', attrs: { language: 'json' }, content: [{ type: 'text', text: '{"a": "```"}\n\n- não é lista' }] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'item' }] }] }] },
    ])
  })

  it('não deixa passar HTML do site testado para o cartão', () => {
    const html = toHtml(parseMarkdown(markdown))
    expect(html).toContain('Linha &lt;b&gt;um&lt;/b&gt;<br>linha dois')
    expect(html).toContain('<ol><li>Abrir <strong>login</strong></li>')
  })

  it('corta o que passa do limite e diz onde está o resto', () => {
    const long = parseMarkdown(`\`\`\`\n${'x'.repeat(9000)}\n\`\`\`\n${'y'.repeat(9000)}\n\nfim`)
    const fitted = fitBlocks(long, 5000, 'veja o anexo')
    expect(JSON.stringify(fitted).length).toBeLessThan(5500)
    expect(fitted.at(-1)).toEqual({ kind: 'paragrafo', text: 'veja o anexo' })
    expect(fitBlocks(parseMarkdown('curto'), 5000, 'veja o anexo')).toHaveLength(1)
  })
})

it('Obsidian: a nota aponta para a captura e uma nota anterior fica como estava', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cofre-obsidian-'))
  const store = new Store(join(dir, 'dados'))
  const image = { name: 'pagina.png', label: 'Página', dataUrl: `data:image/png;base64,${PNG.toString('base64')}` }
  store.addBug({ evidence, images: [image] }, bug)
  expect(() => exportToVault(store, 1, '', true)).toThrow('Escolha a pasta')
  expect(() => exportToVault(store, 1, dir, true)).toThrow('Escolha de novo')
  mkdirSync(join(dir, 'cofre', '.obsidian'), { recursive: true })
  mkdirSync(join(dir, 'cofre', 'Projetos'))
  const first = exportToVault(store, 1, join(dir, 'cofre', 'Projetos'), true)
  const note = readFileSync(first, 'utf8')
  expect(note).toMatch(/^---\ntags:\n  - bug\nseveridade: Alta\n/)
  const [, path] = /!\[Página\]\((.+)\)/.exec(note)!
  expect(readFileSync(join(first, '..', path!)).equals(PNG)).toBe(true)
  for (const secret of SECRETS) expect(note).not.toContain(secret)
  expect(exportToVault(store, 1, join(dir, 'cofre', 'Projetos'), true)).not.toBe(first)
  expect(readFileSync(first, 'utf8')).toBe(note)
  store.close()
})

it('uma resposta que não é a esperada vira um aviso claro, e não um endereço falso', async () => {
  const answer = (status: number, body: string) => new Trackers({ key: (id) => keys[id] ?? null, settings: () => settings, image: () => PNG, fetch: async () => new Response(body, { status }) })
  await expect(answer(200, '{}').send('jira', bug, true)).rejects.toThrow('O Jira não informou o número do item')
  await expect(answer(200, '{}').jiraTypes('QA')).rejects.toThrow('não respondeu no formato esperado')
  await expect(answer(200, '{}').boards()).rejects.toThrow('não respondeu no formato esperado')
  await expect(answer(400, '{"errorMessages":"Sem permissão.","errors":{"campo":{"motivo":"vazio"}}}').send('jira', bug, true)).rejects.toThrow('Sem permissão. vazio')
  const cut = new Trackers({ key: (id) => keys[id] ?? null, settings: () => settings, image: () => PNG, fetch: async () => ({ ok: true, status: 201, text: () => Promise.reject(new Error('terminated')) }) as never })
  await expect(cut.send('jira', bug, true)).rejects.toThrow('Confira se o item foi criado antes de repetir.')
})

describe('status que volta', () => {
  const link = (target: 'jira' | 'businessmap', label: string, origin = server.origin) => ({ target, label, url: `${origin}/${label}`, createdAt: '2026-01-01T00:00:00.000Z' })

  it('lê o status no Jira, também do item que mudou de projeto ou sumiu', async () => {
    server.issues = { 'QA-1': { name: 'Concluído', category: 'done' }, 'QA-2': { name: 'Em análise', category: 'indeterminate' }, 'QA-3': { name: 'A fazer', category: 'new', key: 'LOJA-9' } }
    const links = [...['QA-1', 'QA-2', 'QA-3', 'QA-4'].map((key) => link('jira', key)), link('jira', 'QA-1', 'https://outro.exemplo'), link('businessmap', '5')]
    expect([...(await trackers.states('jira', links))]).toEqual([
      [`${server.origin}/QA-1`, { name: 'Concluído', done: true }],
      [`${server.origin}/QA-2`, { name: 'Em análise', done: false }],
      [`${server.origin}/QA-3`, { name: 'A fazer', done: false }],
      [`${server.origin}/QA-4`, { name: 'Não encontrado', done: false }],
    ])
  })

  it('lê a coluna no Businessmap, e o que foi arquivado ou descartado', async () => {
    server.cards = { 1: { column_id: 14, section: 2 }, 2: { column_id: 15, section: 4 }, 3: { column_id: 16, section: 5, state: 'archived' }, 4: { column_id: 11, section: 1, state: 'discarded' } }
    const states = await trackers.states('businessmap', ['1', '2', '3', '4', '9'].map((id) => link('businessmap', id)))
    expect([...states.values()].map(({ name, done }) => [name, done])).toEqual([['Pronto', false], ['Concluído', true], ['Arquivado', true], ['Descartado', false], ['Não encontrado', false]])
  })

  it('sem chave ou sem item do site não pergunta nada, e uma falha não vira "não encontrado"', async () => {
    keys = {}
    expect((await trackers.states('jira', [link('jira', 'QA-1')])).size).toBe(0)
    expect(server.calls).toEqual([])
    keys = { jira: 'errado' }
    await expect(trackers.states('jira', [link('jira', 'QA-1')])).rejects.toThrow('recusou o e-mail ou o token')
  })

  it('avisa do que foi concluído lá até a pessoa responder, e de novo só quando algo muda', () => {
    const store = new Store(mkdtempSync(join(tmpdir(), 'status-')))
    store.addBug({ evidence, images: [] }, bug)
    const item = link('jira', 'QA-1')
    store.addLink(1, item)
    const set = (name: string, done: boolean) => (store.setLinkStates(new Map([[item.url, { name, done }]])), doneThere(store.bug(1)))
    expect([set('A fazer', false), set('Concluído', true)]).toEqual([false, true])
    store.keepOpen([1])
    expect(set('Concluído', true)).toBe(false)
    expect([set('A fazer', false), set('Concluído', true)]).toEqual([false, true])
    store.setBugStatus(1, 'corrigido')
    expect(doneThere(store.bug(1))).toBe(false)
    store.close()
  })
})
