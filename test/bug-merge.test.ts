import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { strFromU8, unzipSync } from 'fflate'
import { afterEach, expect, it } from 'vitest'
import { buildPrompt } from '../src/main/agents/organize'
import { exportBug, exportToVault } from '../src/main/exporter'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import { filterBugs } from '../src/shared/bug-list'
import { ownerOf } from '../src/shared/bug-merge'
import { bugsOf } from '../src/shared/manual'
import { bugReport, bugToMarkdown } from '../src/shared/markdown'
import { doneThere } from '../src/shared/trackers'
import type { Bug, Draft, Evidence } from '../src/shared/types'
import { evidence, SECRETS } from './fixtures'

const stores: Store[] = []
const open = (dir = mkdtempSync(join(tmpdir(), 'juntar-'))) => {
  const store = new Store(dir)
  stores.push(store)
  return { store, dir }
}
afterEach(() => stores.splice(0).forEach((store) => store.isOpen && store.close()))

const PNG = Buffer.from('89504e470d0a1a0a', 'hex')
const png = (mark: string) => Buffer.concat([PNG, Buffer.from(mark)])
const draft = (mark: string, from: Evidence = evidence): Draft => ({
  id: `rascunho-${mark}`,
  title: mark,
  evidence: { ...from, pageTitle: `Página ${mark}` },
  images: [['pagina.png', 'Página'], ['elemento.png', 'Elemento']].map(([name, label]) => ({ name: name!, label: label!, dataUrl: `data:image/png;base64,${png(`${mark} ${name}`).toString('base64')}` })),
})
const text = (title: string) => ({ title, description: `Descrição de ${title}`, severity: 'alta' as const })
const add = (store: Store, title: string) => store.addBug(draft(title), text(title))
const link = (label: string, done?: boolean) => ({ target: 'jira' as const, label, url: `https://ana.atlassian.net/browse/${label}`, createdAt: '2026-12-22T10:00:00.000Z', ...(done !== undefined && { state: { name: 'x', done } }) })
/** O que identifica um relato, sem o número do bug. */
const content = (store: Store, { id, title, description, severity, status, origin, evidence: facts, images, links, createdAt }: Bug) => ({
  title, description, severity, status, origin, evidence: facts, links, createdAt,
  images: images.map(({ name, label }) => ({ name, label, data: store.image(id, name).toString() })),
})
const files = (dir: string, id: number) => readdirSync(join(dir, 'evidencias', String(id))).sort()

it('juntar e depois separar devolve tudo o que era de cada bug', () => {
  const { store, dir } = open()
  const [main, second, third] = [add(store, 'Total'), add(store, 'Cupom'), add(store, 'Frete')]
  store.addLink(main.id, link('QA-1'))
  store.addLink(second.id, link('QA-2'))
  store.setBugStatus(third.id, 'corrigido')
  const before = [main, second, third].map(({ id }) => content(store, store.bug(id)))

  const joined = store.mergeBugs(main.id, [second.id, third.id])
  expect(store.bugs()).toHaveLength(1)
  expect(joined.items.map(({ title }) => title)).toEqual(['Cupom', 'Frete'])
  expect(joined.links.map(({ label }) => label)).toEqual(['QA-1', 'QA-2'])
  expect(files(dir, main.id)).toHaveLength(6)
  expect(existsSync(join(dir, 'evidencias', String(second.id)))).toBe(false)
  expect(filterBugs(store.bugs(), { search: 'frete', status: '', severity: '', origin: '', kind: '', run: null })).toHaveLength(1)

  const frete = store.splitBug(main.id, 1)
  const cupom = store.splitBug(main.id, 0)
  expect([main.id, cupom.id, frete.id].map((id) => content(store, store.bug(id)))).toEqual(before)
  expect(store.bug(main.id).items).toEqual([])
  expect(files(dir, main.id)).toEqual(['elemento.png', 'pagina.png'])
  expect(() => store.splitBug(main.id, 0)).toThrow('não está mais no bug')
})

it('junta bugs que já tinham itens sem misturar as capturas', () => {
  const { store } = open()
  const ids = ['A', 'B', 'C', 'D'].map((title) => add(store, title).id)
  const [a, b, c, d] = ids as [number, number, number, number]
  store.mergeBugs(a, [b])
  store.mergeBugs(c, [d])
  store.mergeBugs(a, [c, c, a])
  const all = store.bug(a)
  expect(all.items.map(({ title }) => title)).toEqual(['B', 'C', 'D'])
  expect(all.items.map(({ images }) => store.image(a, images[0]!.name).subarray(8).toString())).toEqual(['B pagina.png', 'C pagina.png', 'D pagina.png'])
  // Depois de uma separação, o número de um item não volta para outro que ainda está no bug.
  store.splitBug(a, 0)
  store.addItem(a, draft('E'), text('E'))
  const names = store.bug(a).items.flatMap(({ images }) => images.map(({ name }) => name))
  expect(new Set(names).size).toBe(names.length)
  expect(() => store.mergeBugs(a, [a])).toThrow('pelo menos dois')
})

it('uma falha no meio da junção ou da separação não perde bug nem captura', () => {
  const { store, dir } = open()
  const [main, second] = [add(store, 'Total').id, add(store, 'Cupom').id]
  const before = [main, second].map((id) => content(store, store.bug(id)))
  const same = () => {
    expect([main, second].map((id) => content(store, store.bug(id)))).toEqual(before)
    expect([files(dir, main), files(dir, second)]).toEqual([['elemento.png', 'pagina.png'], ['elemento.png', 'pagina.png']])
  }
  const db = (store as unknown as { db: DatabaseSync }).db
  db.exec("CREATE TRIGGER nao_apaga BEFORE DELETE ON bugs BEGIN SELECT RAISE(ABORT, 'disco cheio'); END")
  expect(() => store.mergeBugs(main, [second])).toThrow('disco cheio')
  same()
  db.exec('DROP TRIGGER nao_apaga')

  store.mergeBugs(main, [second])
  const joined = files(dir, main)
  db.exec("CREATE TRIGGER nao_muda BEFORE UPDATE OF items ON bugs BEGIN SELECT RAISE(ABORT, 'disco cheio'); END")
  expect(() => store.splitBug(main, 0)).toThrow('disco cheio')
  expect(store.bugs()).toHaveLength(1)
  expect(files(dir, main)).toEqual(joined)
  expect(readdirSync(join(dir, 'evidencias'))).toEqual([String(main)])
  expect(() => store.addItem(main, draft('X'), text('X'))).toThrow('disco cheio')
  expect(files(dir, main)).toEqual(joined)
})

it('uma captura que já tinha sumido não impede a junção', () => {
  const { store, dir } = open()
  const [main, second] = [add(store, 'Total').id, add(store, 'Cupom').id]
  rmSync(join(dir, 'evidencias', String(second), 'pagina.png'))
  expect(store.mergeBugs(main, [second]).items[0]!.images.map(({ label }) => label)).toEqual(['Elemento'])
})

it('o teste manual passa a apontar para o bug principal', () => {
  const { store } = open()
  store.manual.startSession('Carrinho', 30, '')
  const [main, second] = [add(store, 'Total').id, add(store, 'Cupom').id]
  store.manual.linkBug(main)
  store.manual.linkBug(second)
  store.mergeBugs(main, [second])
  expect(bugsOf(store.manual.active!).map(({ id }) => id)).toEqual([main])
  // Separado, o bug volta para o trabalho em que foi relatado.
  const back = store.splitBug(main, 0)
  expect(store.manual.active!.bugs).toEqual([{ id: main }, { id: back.id }])
})

it('uma captura que sumiu de um item não impede a separação', () => {
  const { store, dir } = open()
  const [main, second] = [add(store, 'Total').id, add(store, 'Cupom').id]
  const { items } = store.mergeBugs(main, [second])
  rmSync(join(dir, 'evidencias', String(main), items[0]!.images[0]!.name))
  expect(store.splitBug(main, 0).images.map(({ label }) => label)).toEqual(['Elemento'])
})

it('o relato da lista guarda o trabalho em que foi feito', () => {
  const { store } = open()
  const work = store.manual.startSession('Carrinho', 30, '').id
  store.collection.put(draft('Um'), text('Um'), null, { work, step: 2 })
  // Editar o item não troca o trabalho.
  store.collection.put(draft('Um'), text('Dois'), null, { work: 99 })
  expect(store.collection.list().map(({ title, work: from }) => [title, from])).toEqual([['Dois', { work, step: 2 }]])
  store.manual.finish(work)
  store.manual.linkBug(1, { work, item: 'x' })
  expect(store.manual.work(work).bugs).toEqual([{ id: 1, item: 'x' }])
})

it('dois itens nunca têm o mesmo instante, que é o que os identifica', () => {
  const { store } = open()
  const { id } = add(store, 'Total')
  for (const mark of ['A', 'B', 'C', 'D']) store.addItem(id, draft(mark), text(mark))
  expect(new Set(store.bug(id).items.map(({ createdAt }) => createdAt)).size).toBe(4)
})

it('um bug reunido continua na atividade do agente que o relatou', () => {
  const { store } = open()
  const main = add(store, 'Total').id
  const found = store.addBug(draft('Cupom'), text('Cupom'), { origin: { run: 'r1', name: 'Explorar' } }).id
  store.mergeBugs(main, [found])
  expect(filterBugs(store.bugs(), { search: '', status: '', severity: '', origin: '', kind: '', run: 'r1' })).toHaveLength(1)
})

it('a lista volta depois de fechar e vira vários bugs ou um só', () => {
  const { store, dir } = open()
  for (const mark of ['Um', 'Dois', 'Tres']) store.collection.put(draft(mark), text(mark), null)
  store.collection.put({ ...draft('Dois'), images: draft('Novo').images }, { ...text('Dois'), severity: 'critica' }, null)
  store.close()

  const { store: again } = open(dir)
  expect(again.collection.list().map(({ title, severity }) => [title, severity])).toEqual([['Um', 'alta'], ['Dois', 'critica'], ['Tres', 'alta']])
  const [one] = again.saveCollection('juntos')
  expect(one!.title).toBe('Um')
  expect(one!.items.map(({ title }) => title)).toEqual(['Dois', 'Tres'])
  expect(new Set([one!.createdAt, ...one!.items.map(({ createdAt }) => createdAt)]).size).toBe(3)
  expect(again.image(one!.id, one!.items[0]!.images[0]!.name).toString()).toContain('Novo pagina.png')
  expect(again.collection.list()).toEqual([])
  expect(readdirSync(join(dir, 'lista'))).toEqual([])

  for (const mark of ['Um', 'Dois']) again.collection.put(draft(mark), text(mark), null)
  expect(again.saveCollection('separados').map(({ title, items }) => [title, items.length])).toEqual([['Um', 0], ['Dois', 0]])
  expect(() => again.saveCollection('separados')).toThrow('vazia')
})

it('uma falha ao salvar a lista não cria nenhum bug e mantém a lista', () => {
  const { store, dir } = open()
  for (const mark of ['Um', 'Dois']) store.collection.put(draft(mark), text(mark), null)
  const db = (store as unknown as { db: DatabaseSync }).db
  db.exec("CREATE TRIGGER so_um BEFORE INSERT ON bugs WHEN NEW.title = 'Dois' BEGIN SELECT RAISE(ABORT, 'disco cheio'); END")
  let unseen = -1
  store.onUnseen = (count) => (unseen = count)
  expect(() => store.saveCollection('separados')).toThrow('disco cheio')
  expect(store.bugs()).toEqual([])
  expect(unseen).toBe(0)
  expect(readdirSync(join(dir, 'evidencias'))).toEqual([])
  expect(store.collection.draft('rascunho-Dois').images).toHaveLength(2)
  store.collection.remove(['rascunho-Um'])
  expect(store.collection.list()).toHaveLength(1)
  expect(() => store.collection.draft('../evidencias')).toThrow('não está mais na lista')
})

const joined = (store: Store) => {
  const main = add(store, 'Total').id
  store.addItem(main, draft('Cupom'), { title: 'Cupom de ana@empresa.com', description: '# Título\n\n```\n# comentário\n', severity: 'baixa' })
  return store.bug(main)
}

it('todos os itens saem no relato, com as capturas, e o mascaramento vale para cada um', () => {
  const { store, dir } = open()
  const bug = joined(store)
  const plain = bugToMarkdown(bug, false)
  expect(plain).toContain('- Itens: 2')
  expect(plain).toContain('## Item 2: Cupom de ana@empresa.com')
  expect(plain).toContain('![Item 2: Elemento](item2-elemento.png)')
  // Um comentário dentro do bloco de código não é título, e o bloco aberto não engole o que vem depois.
  expect(plain).toContain('\n# comentário\n')
  expect(plain).toContain('## Dados técnicos do item 2\n\n### Ambiente')
  expect(plain.indexOf('## Item 2')).toBeLessThan(plain.indexOf('## Ambiente'))
  expect(plain.match(/s3nh4!/g)!.length).toBeGreaterThan(1)

  const prompt = (mask: boolean) => buildPrompt('nota', bug.evidence, mask, undefined, undefined, bug.items)
  expect(prompt(false)).toContain('Este bug reúne 2 itens')
  const profile = strFromU8(unzipSync(exportProfile(store))['perfil.json']!)
  for (const secret of SECRETS) {
    expect(bugToMarkdown(bug, true)).not.toContain(secret)
    expect(bugReport(bug, true).body).not.toContain(secret)
    expect(prompt(true)).not.toContain(secret)
    expect(profile).not.toContain(secret)
  }

  const target = mkdtempSync(join(tmpdir(), 'saida-'))
  const file = exportBug(store, bug.id, target, true)
  expect(readdirSync(join(file, '..')).sort()).toEqual(['bug.md', 'elemento.png', 'item2-elemento.png', 'item2-pagina.png', 'pagina.png'])
  const vault = mkdtempSync(join(tmpdir(), 'cofre-'))
  mkdirSync(join(vault, '.obsidian'))
  const note = readFileSync(exportToVault(store, bug.id, vault, true), 'utf8')
  const [, folder] = /\((anexos\/[^/]+)\/item2-pagina\.png\)/.exec(note)!
  expect(readdirSync(join(vault, 'SentinelQA', folder!))).toHaveLength(4)
  expect(files(dir, bug.id)).toHaveLength(4)
})

it('a captura coberta de um item é a que sai na exportação e no perfil', () => {
  const { store, dir } = open()
  const bug = joined(store)
  const { name } = bug.items[0]!.images[0]!
  const file = join(dir, 'evidencias', String(bug.id), name)
  expect(store.image(bug.id, name)).toEqual(readFileSync(file))
  // A cobertura alcança a tela do teste do próprio item, e não a do principal.
  expect(ownerOf(bug, name)).toEqual({ report: bug.items[0], name: 'pagina.png' })
  expect(ownerOf(bug, 'pagina.png')!.report).toBe(bug)
  expect(ownerOf(bug, 'outra.png')).toBeNull()
  const covered = png('coberta')
  // A troca pela interface passa pelo editor de imagem: aqui basta o arquivo que ele grava.
  writeFileSync(file, covered)
  const target = mkdtempSync(join(tmpdir(), 'saida-'))
  expect(readFileSync(join(exportBug(store, bug.id, target, true), '..', name))).toEqual(covered)
  expect(Buffer.from(unzipSync(exportProfile(store))[`bugs/${bug.id}/${name}`]!)).toEqual(covered)
})

it('os itens vão no perfil, e importar de novo não repete nem o que foi separado', () => {
  const { store } = open()
  store.saveSettings({ mask: false })
  const bug = joined(store)
  const file = exportProfile(store)
  const { store: other } = open()
  expect(importProfile(other, file).summary.bugs).toBe(1)
  const [copy] = other.bugs()
  expect(copy!.items).toEqual(bug.items)
  expect(other.image(copy!.id, bug.items[0]!.images[0]!.name)).toEqual(store.image(bug.id, bug.items[0]!.images[0]!.name))
  store.splitBug(bug.id, 0)
  expect(importProfile(other, exportProfile(store)).summary.bugs).toBe(0)
})

it('importar de novo traz os itens que o bug ganhou depois', async () => {
  const { store } = open()
  store.saveSettings({ mask: false })
  const main = add(store, 'Total').id
  const { store: other, dir } = open()
  importProfile(other, exportProfile(store))
  other.addItem(1, draft('Daqui'), text('Daqui'))
  // O instante identifica o relato: em computadores diferentes, dois não nascem no mesmo milissegundo.
  await new Promise((resolve) => setTimeout(resolve, 20))
  const second = add(store, 'Cupom').id
  store.addLink(second, link('QA-2'))
  store.mergeBugs(main, [second])
  importProfile(other, exportProfile(store))
  const [bug] = other.bugs()
  expect(bug!.items.map(({ title }) => title)).toEqual(['Daqui', 'Cupom'])
  expect(bug!.links.map(({ label }) => label)).toEqual(['QA-2'])
  expect(other.image(bug!.id, bug!.items[1]!.images[0]!.name).toString()).toContain('Cupom pagina.png')
  importProfile(other, exportProfile(store))
  expect(other.bugs()[0]!.items).toHaveLength(2)

  // Uma falha no meio não deixa capturas soltas.
  store.addItem(main, draft('Frete'), text('Frete'))
  const before = files(dir, bug!.id)
  ;(other as unknown as { db: DatabaseSync }).db.exec("CREATE TRIGGER nao_muda BEFORE UPDATE OF items ON bugs BEGIN SELECT RAISE(ABORT, 'disco cheio'); END")
  expect(() => importProfile(other, exportProfile(store))).toThrow('disco cheio')
  expect(files(dir, bug!.id)).toEqual(before)
})

it('um bug de antes continua igual', () => {
  const dir = mkdtempSync(join(tmpdir(), 'antigo-'))
  const db = new DatabaseSync(join(dir, 'sentinelqa.db'))
  db.exec(`CREATE TABLE bugs (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL,
    severity TEXT NOT NULL, evidence TEXT NOT NULL, images TEXT NOT NULL, links TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL);
    INSERT INTO bugs VALUES (1, 'antigo', '', 'alta', '${JSON.stringify(evidence).replaceAll("'", "''")}', '[]', '[]', '2026-12-22T00:00:00.000Z')`)
  db.close()
  const { store } = open(dir)
  expect(store.bug(1).items).toEqual([])
  expect(bugToMarkdown(store.bug(1), false)).not.toMatch(/Itens:|## Item/)
})

it('um bug reunido só conta como concluído lá quando todos os itens dele estão', () => {
  const items = [{ links: [link('QA-2').url] }]
  expect(doneThere({ status: 'aberto', links: [link('QA-1', false), link('QA-2', true)], items })).toBe(false)
  expect(doneThere({ status: 'aberto', links: [link('QA-1', true), link('QA-2', true)], items })).toBe(true)
  expect(doneThere({ status: 'aberto', links: [link('QA-1', false), link('QA-3', true)] })).toBe(true)
  expect(doneThere({ status: 'aberto', links: [link('QA-1')] })).toBe(false)
})
