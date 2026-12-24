import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { ProjectFolder } from '../src/main/project-files'
import { Projects } from '../src/main/projects'
import { Spending } from '../src/main/spending'
import { Storage } from '../src/main/storage'
import { Store } from '../src/main/store'
import { ProjectSecrets } from '../src/main/vault'
import { cleanupLimit, fileSize, previewText, unusedSecrets } from '../src/shared/storage'
import type { Run } from '../src/shared/types'
import { bug, evidence } from './fixtures'

const DAY = 24 * 60 * 60_000
const ago = (days: number) => new Date(Date.now() - days * DAY)
const steps = [{ action: 'abrir' as const, url: 'https://loja.test/' }]
const run = (startedAt: Date): Omit<Run, 'id'> => ({ kind: 'teste', title: 'Login', startedAt: startedAt.toISOString(), durationMs: 5, ok: false, message: 'x', connector: null, model: null, costUsd: null, browser: 'embutido', actions: [] })
const cipher = (state = { readable: true }) => ({
  state,
  isEncryptionAvailable: () => true,
  encryptString: (text: string) => Buffer.from(text).reverse(),
  decryptString: (data: Buffer) => {
    if (!state.readable) throw new Error('outro usuário')
    return Buffer.from(data).reverse().toString()
  },
})

let dir = ''
let busy = false
let lock = cipher()
let store: Store
let secrets: ProjectSecrets
let storage: Storage
let projects: Projects

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'armazenamento-'))
  busy = false
  lock = cipher()
  store = new Store(join(dir, 'dados'))
  secrets = new ProjectSecrets(join(dir, 'dados', 'senhas-dos-projetos'), lock)
  storage = new Storage(store, { dir: join(dir, 'dados'), emulator: join(dir, 'dados', 'SentinelQA-emulador'), secrets, busy: () => busy })
  projects = new Projects(store, { secrets: (id) => secrets.of(id), copies: join(dir, 'copias'), busy: () => null, onChange: () => {}, onProblem: () => {} })
})
afterEach(() => store.close())

const inData = (...path: string[]) => join(dir, 'dados', ...path)
const old = (file: string, days: number) => utimesSync(file, ago(days), ago(days))
/** Um de cada coisa guardada, tudo com um ano. */
function fill() {
  const test = store.addTest({ feature: 'Loja', name: 'Login', steps, viewport: { width: 800, height: 600 } })
  const lastRun = { startedAt: ago(400).toISOString(), durationMs: 5, ok: false, failedStep: 0, message: 'x', browser: 'embutido' as const, environment: '' }
  const film = join(dir, 'filme.webm')
  writeFileSync(film, 'vídeo')
  store.updateTest(test.id, { lastRun }, Buffer.from('tela'), film)
  const saved = store.addBug({ evidence, images: [{ name: 'pagina.png', label: 'Página', dataUrl: `data:image/png;base64,${Buffer.from('captura').toString('base64')}` }] }, bug)
  store.saveScreen(test.id, { key: 'aprovada', label: 'Início', current: Buffer.from('a aprovar'), difference: null })
  store.approveScreen(test.id, 'aprovada')
  store.saveScreen(test.id, { key: 'pendente', label: 'Fim', current: Buffer.from('pendente'), difference: Buffer.from('diferença') })
  store.addRun(run(ago(400)))
  store.addRun(run(ago(1)))
  const files = [inData('falhas', `${test.id}.jpg`), inData('falhas', `${test.id}.webm`), inData('telas', `${test.id}`, 'aprovada.aprovada.png'), inData('telas', `${test.id}`, 'pendente.atual.png'), inData('evidencias', `${saved.id}`, 'pagina.png')]
  for (const file of files) old(file, 400)
  return { test, saved, files }
}
/** O que nenhuma limpeza pode mudar. */
const kept = () => ({ tests: store.tests(), bugs: store.bugs(), spent: store.spentSince('2000'), sources: store.spendingSince('2000'), settings: store.settings(), methods: store.methods() })

it('limpar tudo só tira vídeos, telas de falha e histórico', async () => {
  const { test, saved, files } = fill()
  store.addSpending('a', 'Claude', 4)
  const before = kept()
  expect(await storage.view()).toMatchObject({ videos: { count: 1, bytes: 6 }, telas: { count: 1, bytes: 4 }, historico: { count: 2 }, bugs: 7, emulator: 0 })
  expect(storage.clean('videos')).toEqual({ count: 1, bytes: 6, busy: 0 })
  expect(storage.clean('telas')).toEqual({ count: 1, bytes: 4, busy: 0 })
  expect(storage.clean('historico')).toMatchObject({ count: 2, busy: 0 })
  expect(files.map((file) => existsSync(file))).toEqual([false, false, true, true, true])
  expect(store.approvedScreen(test.id, 'aprovada')?.toString()).toBe('a aprovar')
  expect(store.image(saved.id, 'pagina.png').toString()).toBe('captura')
  expect(store.runs('2000')).toEqual([])
  expect(kept()).toEqual(before)
  expect(store.failureCleaned(test.id)).toBe(true)
  // Uma falha nova volta a ter tela, e a marca da limpeza não fica para trás.
  store.updateTest(test.id, { lastRun: null }, null)
  expect(store.failureCleaned(test.id)).toBe(false)
  expect(() => storage.clean('evidencias' as never)).toThrow('não pode ser limpo')
})

it('a tela e o vídeo da primeira falha saem junto, sem marcar a última como apagada', () => {
  const { test } = fill()
  const first = ['jpg', 'webm'].map((type) => inData('falhas', `${test.id}-primeira.${type}`))
  for (const file of first) writeFileSync(file, 'primeira')
  rmSync(inData('falhas', `${test.id}.jpg`))
  expect(storage.clean('telas')).toMatchObject({ count: 1 })
  expect(storage.clean('videos')).toMatchObject({ count: 2 })
  expect(first.map((file) => existsSync(file))).toEqual([false, false])
  expect(store.failureCleaned(test.id)).toBe(false)
})

it('o limite de gasto do mês continua valendo depois de limpar o histórico, também ao reabrir', () => {
  store.saveSettings({ spendLimits: { run: null, month: 5 } })
  const claude = { id: 'claude' as const, name: 'Claude' }
  new Spending(store, () => {}).add('trabalho', claude, 'sonnet', { costUsd: 5 })
  store.addRun({ ...run(new Date()), connector: 'Claude', costUsd: 5 })
  storage.clean('historico')
  expect(() => new Spending(store, () => {}).check(claude)).toThrow('acabaram')
  store.close()
  store = new Store(join(dir, 'dados'))
  expect(new Spending(store, () => {}).month()).toBe(5)
  expect(() => new Spending(store, () => {}).check(claude)).toThrow('acabaram')
})

it('a limpeza automática vem desligada e respeita o prazo', () => {
  const { files } = fill()
  writeFileSync(inData('falhas', '99.webm'), 'recente')
  secrets.of('p').set('/SENHA', randomUUID())
  storage.tick()
  expect(storage.cleanOld()).toEqual({ count: 0, bytes: 0, busy: 0 })
  expect(files.every((file) => existsSync(file))).toBe(true)
  store.saveSettings({ cleanup: 90 })
  expect(storage.previewOf(90)).toMatchObject({ videos: { count: 1 }, telas: { count: 1 }, historico: { count: 1 } })
  busy = true
  storage.tick()
  expect(() => storage.cleanOld()).toThrow('Espere o teste ou o agente terminar')
  expect(existsSync(files[0]!)).toBe(true)
  busy = false
  const before = kept()
  storage.tick()
  expect(files.map((file) => existsSync(file))).toEqual([false, false, true, true, true])
  expect(existsSync(inData('falhas', '99.webm'))).toBe(true)
  expect(store.runs('2000')).toHaveLength(1)
  expect(kept()).toEqual(before)
  expect(secrets.keys()).toEqual(['p//SENHA'])
  // Uma vez por dia: no mesmo dia, nada; no seguinte, de novo.
  writeFileSync(files[1]!, 'outro')
  old(files[1]!, 400)
  storage.tick()
  expect(existsSync(files[1]!)).toBe(true)
  storage.tick(new Date(Date.now() + DAY))
  expect(existsSync(files[1]!)).toBe(false)
})

it.each([0, -1, NaN, 1, 7, Infinity])('um prazo fora da lista, %s, não apaga nada', (days) => {
  fill()
  expect(cleanupLimit(days)).toBeNull()
  store.saveSettings({ cleanup: days })
  expect(storage.cleanOld().count).toBe(0)
})

it('atalhos e arquivos fora do esperado não são seguidos, medidos nem apagados', async () => {
  const { files } = fill()
  const outside = join(dir, 'fora')
  mkdirSync(outside)
  const mine = join(outside, '7.jpg')
  writeFileSync(mine, 'x'.repeat(5000))
  old(mine, 400)
  symlinkSync(mine, inData('falhas', '7.jpg'))
  symlinkSync(outside, inData('falhas', '8.webm'))
  // A marca da limpeza também não pode ser escrita do outro lado de um atalho.
  const note = join(outside, 'nota.txt')
  writeFileSync(note, 'minha')
  symlinkSync(note, files[0]!.replace('.jpg', '.limpa'))
  mkdirSync(inData('falhas', '9.webm'))
  const others = ['minha.jpg', '1.jpg.nova', '1.png', 'x1.webm'].map((name) => inData('falhas', name))
  for (const file of others) {
    writeFileSync(file, 'meu')
    old(file, 400)
  }
  const { others: size } = await storage.view()
  expect(size).toBeLessThan(5000 + lstatSync(inData('sentinelqa.db')).size + 5_000_000)
  storage.clean('telas')
  storage.clean('videos')
  store.saveSettings({ cleanup: 30 })
  storage.cleanOld()
  expect(readFileSync(mine)).toHaveLength(5000)
  expect(readFileSync(note, 'utf8')).toBe('minha')
  expect([inData('falhas', '7.jpg'), inData('falhas', '8.webm'), inData('falhas', '9.webm'), ...others].every((file) => lstatSync(file))).toBe(true)
  expect(existsSync(files[0]!)).toBe(false)
})

it('com a pasta das falhas trocada por um atalho, nada sai do outro lado', async () => {
  fill()
  const outside = join(dir, 'fora')
  renameSync(inData('falhas'), outside)
  const name = `${store.tests()[0]!.id}.jpg`
  writeFileSync(join(outside, 'grande.bin'), Buffer.alloc(3_000_000))
  const before = (await storage.view()).total
  symlinkSync(outside, inData('falhas'))
  expect((await storage.view()).total).toBe(before)
  expect([storage.clean('telas').count, storage.clean('videos').count]).toEqual([0, 0])
  expect(existsSync(join(outside, name))).toBe(true)
})

it('senha sem uso é a de um dado excluído ou de um projeto que sumiu, e só ela sai', () => {
  const [used, gone, lost] = [randomUUID(), randomUUID(), randomUUID()]
  projects.create({ name: 'Loja', dir: join(dir, 'loja'), site: 'https://loja.test', copy: false, login: null, workflow: false })
  const project = store.project!
  const own = { name: 'Homologação', site: 'https://hml.loja.test', api: '', data: [{ name: 'SENHA_ADMIN', value: used, secret: true }, { name: 'ANTIGA', value: gone, secret: true }] }
  store.saveSettings({ environments: [own], data: [{ name: 'SENHA_ADMIN', value: used, secret: true }] })
  expect(storage.unusedSecrets()).toEqual([])
  store.saveSettings({ environments: [{ ...own, data: own.data.slice(0, 1) }] })
  secrets.of('outro').set('/SENHA_ADMIN', lost)
  const id = project.content.id
  const list = storage.unusedSecrets()
  expect(list).toEqual([
    { key: `${id}/Homologação/ANTIGA`, label: 'Projeto Loja: ANTIGA, em Homologação' },
    { key: 'outro//SENHA_ADMIN', label: 'Projeto não encontrado: SENHA_ADMIN' },
  ])
  for (const value of [used, gone, lost]) expect(JSON.stringify(list)).not.toContain(value)

  // Pedir uma senha em uso não a apaga, nem uma que voltou a ser usada.
  expect(storage.deleteUnusedSecrets([`${id}/Homologação/SENHA_ADMIN`, `${id}//SENHA_ADMIN`])).toBe(0)
  expect(storage.deleteUnusedSecrets(list.map(({ key }) => key))).toBe(2)
  expect(secrets.keys()?.sort()).toEqual([`${id}//SENHA_ADMIN`, `${id}/Homologação/SENHA_ADMIN`])
  expect(new ProjectSecrets(join(dir, 'dados', 'senhas-dos-projetos'), cipher()).of(id).get('/SENHA_ADMIN')).toBe(used)

  // Fechado, o projeto continua conhecido. Sem a pasta, não.
  projects.close()
  expect(storage.unusedSecrets()).toEqual([])
  rmSync(join(dir, 'loja'), { recursive: true })
  expect(storage.unusedSecrets().map(({ label }) => label).sort()).toEqual(['Projeto não encontrado: SENHA_ADMIN', 'Projeto não encontrado: SENHA_ADMIN, em Homologação'])
})

it('um projeto que não pôde ser lido por inteiro não perde senha', () => {
  projects.create({ name: 'Loja', dir: join(dir, 'loja'), site: 'https://loja.test', copy: false, login: null, workflow: false })
  store.saveSettings({ data: [{ name: 'SENHA', value: randomUUID(), secret: true }] })
  projects.close()
  const data = join(dir, 'loja', 'data', 'dados.json')
  const good = readFileSync(data)
  writeFileSync(data, '{ quebrado')
  expect(storage.unusedSecrets()).toEqual([])
  writeFileSync(data, good)
  writeFileSync(join(dir, 'loja', '.sentinelqa', 'projeto.json'), '<<<<<<<')
  expect(storage.unusedSecrets()).toEqual([])
})

it('um cofre que não abre não perde nada', () => {
  secrets.of('p').set('/A', randomUUID())
  const before = readFileSync(inData('senhas-dos-projetos'))
  lock.state.readable = false
  const closed = new ProjectSecrets(inData('senhas-dos-projetos'), lock)
  const other = new Storage(store, { dir: inData(), emulator: '', secrets: closed, busy: () => false })
  expect(() => other.unusedSecrets()).toThrow('O cofre deste computador não pôde ser lido. Nada foi apagado.')
  expect(() => other.deleteUnusedSecrets(['p//A'])).toThrow('Nada foi apagado')
  expect(readFileSync(inData('senhas-dos-projetos'))).toEqual(before)
})

it('os textos dizem o tamanho e a quantidade', () => {
  expect([0, 900, 2048, 640 * 1024 ** 2, 1.84 * 1024 ** 3].map(fileSize)).toEqual(['0 bytes', '900 bytes', '2 KB', '640 MB', '1,8 GB'])
  expect(previewText({ videos: { count: 41, bytes: 1024 ** 2 }, telas: { count: 60, bytes: 0 }, historico: { count: 1204, bytes: 0 } })).toBe('Agora saem 41 vídeos, 60 telas e 1.204 execuções, 1 MB. Depois, a limpeza é diária.')
  expect(previewText({ videos: { count: 1, bytes: 1024 }, telas: { count: 0, bytes: 0 }, historico: { count: 0, bytes: 0 } })).toBe('Agora sai 1 vídeo, 1 KB. Depois, a limpeza é diária.')
  expect(unusedSecrets(['a/x/y/B', 'z//B'], [{ id: 'a', name: 'Loja', used: null }], true)).toEqual([])
})

it('uma barra no nome do ambiente ou do dado não mistura duas senhas, e a chave de antes continua lida', () => {
  const [first, second, before] = [randomUUID(), randomUUID(), randomUUID()]
  projects.create({ name: 'Loja', dir: join(dir, 'loja'), site: 'https://loja.test', copy: false, login: null, workflow: false })
  const id = store.project!.content.id
  const place = (name: string, datum: string, value: string) => ({ name, site: `https://${encodeURIComponent(name).toLowerCase().replaceAll('%', '')}.loja.test`, api: '', data: [{ name: datum, value, secret: true }] })
  store.saveSettings({ environments: [place('Loja/Teste', 'SENHA', first), place('Loja', 'Teste/SENHA', second)] })
  const values = () => new ProjectFolder(join(dir, 'loja'), { secrets: secrets.of(id), copies: '' }).read().content.environments.map(({ data }) => data![0]!.value)
  expect(values()).toEqual([first, second])
  expect(storage.unusedSecrets()).toEqual([])
  // Gravada por uma versão anterior.
  secrets.of(id).set('Loja%2FTeste/SENHA', '')
  secrets.of(id).set('Loja/Teste/SENHA', before)
  expect(values()[0]).toBe(before)
  // Sem outro dado na mesma chave antiga, ela sai ao salvar, e a senha apagada não volta.
  store.saveSettings({ environments: [place('Loja/Teste', 'SENHA', before)] })
  expect(secrets.keys()).toEqual([`${id}/Loja%2FTeste/SENHA`])
  store.saveSettings({ environments: [place('Loja/Teste', 'SENHA', '')] })
  expect(values()).toEqual([''])
})

it('excluir vários testes tira todos ou nenhum, e as imagens só saem com eles', () => {
  const { test, files } = fill()
  const other = store.addTest({ feature: 'Loja', name: 'Compra', steps, viewport: null })
  const raw = (store as unknown as { db: { exec(sql: string): void } }).db
  raw.exec(`CREATE TRIGGER trava BEFORE DELETE ON tests WHEN OLD.id = ${other.id} BEGIN SELECT RAISE(ABORT, 'preso'); END`)
  expect(() => store.deleteTests([test.id, other.id])).toThrow('preso')
  expect(store.tests()).toHaveLength(2)
  expect(files.every((file) => existsSync(file))).toBe(true)
  raw.exec('DROP TRIGGER trava')
  store.deleteTests([test.id, other.id])
  expect(store.tests()).toEqual([])
  expect(existsSync(files[0]!)).toBe(false)
})
