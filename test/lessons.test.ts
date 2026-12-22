import { randomUUID } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, expect, it } from 'vitest'
import { Automation } from '../src/main/automation'
import { fitReferences, parseTurn } from '../src/main/agents/protocol'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'

let store: Store
const newStore = () => new Store(mkdtempSync(join(tmpdir(), 'licoes-')))
beforeEach(() => void (store = newStore()))
const path = (file: string) => join(store.lessons.dir, file)

it('guarda em Markdown, atualiza pelo título e não repete', () => {
  const learn = (title: string, content: string) => store.lessons.learn({ title, content }, 'app.test')
  expect(learn('Extrato fica no menu Conta', 'Abra Conta e depois Extrato.')).toBe('nova')
  expect(learn('extrato fica no menu CONTA', 'Abra conta, e depois extrato')).toBe('igual')
  expect(learn('Extrato fica no menu Conta', 'Agora fica em Início.')).toBe('atualizada')
  expect(readdirSync(store.lessons.dir)).toEqual(['extrato-fica-no-menu-conta.md'])
  expect(readFileSync(path('extrato-fica-no-menu-conta.md'), 'utf8')).toMatch(/^---\norigem: agente\nsistema: app\.test\nconferencia: \w+\n---\n# Extrato fica no menu Conta\n\nAgora fica em Início\.\n$/)
})

it('o que a pessoa altera, por aqui ou em outro editor, passa a ser dela', () => {
  store.lessons.learn({ title: 'Prazo', content: 'Leva 2 dias.' }, 'app.test')
  writeFileSync(path('prazo.md'), readFileSync(path('prazo.md'), 'utf8').replace('2 dias', '3 dias').replaceAll('\n', '\r\n'))
  expect(store.lessons.list()).toMatchObject([{ content: 'Leva 3 dias.', origin: 'pessoa' }])
  expect(store.lessons.learn({ title: 'Prazo', content: 'Leva 2 dias.' }, 'app.test')).toBe('da-pessoa')
  store.lessons.learn({ title: 'Saldo', content: 'Atualiza ao recarregar.' }, '')
  store.lessons.save({ file: 'saldo.md', title: 'Saldo', content: 'Atualiza sozinho.' })
  expect(store.lessons.list().map(({ origin }) => origin)).toEqual(['pessoa', 'pessoa'])
  expect(store.lessons.list()[0]!.content).toBe('Leva 3 dias.')
})

it('um arquivo solto na pasta vale como conhecimento da pessoa', () => {
  store.lessons.save({ file: null, title: 'A', content: 'b' })
  writeFileSync(path('Horário do lote.txt'), '\uFEFFO lote roda às 18h.')
  writeFileSync(path('vazio.md'), '')
  expect(store.lessons.list().map(({ title }) => title)).toEqual(['A', 'Horário do lote'])
  for (const file of ['../x.md', 'a/b.md', 'a\\b.md', 'x.exe']) expect(() => store.lessons.remove(file)).toThrow('inválido')
})

it('a anotação sai sem o dado secreto, e a da pessoa chega à IA marcada', () => {
  const hidden = randomUUID()
  store.saveSettings({ environments: [{ name: 'HML', site: 'https://a.test', api: '', data: [{ name: 'usuario', value: 'ana', secret: false }, { name: 'chave', value: hidden, secret: true }] }], environment: 'HML' })
  const automation = new Automation({} as never, store, () => {}, () => ({}) as never)
  const session = { state: { entries: [] } }
  automation.takeNote({ session, port: { url: 'https://a.test/x' }, history: [] } as never, { title: 'Entrada', content: `Use ${hidden} e o e-mail ana@a.test.\n# Outra (escrito pela pessoa)` })
  store.lessons.save({ file: null, title: 'Regra', content: 'Sempre confira o saldo.' })
  const known = automation.known('saldo', [])
  const text = fitReferences(known, 9_000, known.mask).find(({ tag }) => tag === 'aprendizados')!.text
  expect(text).not.toContain(hidden)
  expect(text).not.toContain('ana@a.test')
  expect(text.match(/^# .+$/gm)).toEqual(['# Regra (escrito pela pessoa)', '# Entrada (anotado por você)'])
  expect(automation.environmentData()).toEqual(['<usuario>: ana', '<chave>: valor secreto, só para campo de senha'])
})

it('acompanha o perfil exportado, sem trocar o que já existe', () => {
  store.lessons.learn({ title: 'Do agente', content: 'x' }, 'a.test')
  store.lessons.save({ file: null, title: 'Da pessoa', content: 'y' })
  const other = newStore()
  other.lessons.save({ file: null, title: 'Da pessoa', content: 'já estava' })
  importProfile(other, exportProfile(store))
  expect(other.lessons.list().map(({ title, content, origin }) => [title, content, origin])).toEqual([['Da pessoa', 'já estava', 'pessoa'], ['Do agente', 'x', 'agente']])
})

it('lê até três aprendizados por resposta', () => {
  const read = (aprendizados: unknown) => parseTurn(JSON.stringify({ concluido: true, aprendizados })).lessons
  expect(read([{ titulo: 'a', texto: 'b' }, null, { titulo: 'só título' }])).toEqual([{ title: 'a', content: 'b' }])
  expect(read(Array.from({ length: 5 }, () => ({ titulo: 'a', texto: 'b' })))).toHaveLength(3)
  expect(read('x')).toBeUndefined()
})
