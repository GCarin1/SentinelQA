import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Automation } from '../src/main/automation'
import { inCondition } from '../src/main/browsers/port'
import { Driver } from '../src/main/driver'
import { Store } from '../src/main/store'
import { NETWORK_SPEED, networkIn, networkRefused } from '../src/shared/condition'
import { waitsIn } from '../src/shared/environments'
import { attemptsText, isUnstable, resultChanges, type PastRun } from '../src/shared/history'
import { evidenceToMarkdown } from '../src/shared/markdown'
import { openMethods } from '../src/shared/methods'
import { summarize } from '../src/shared/metrics'
import { testReport } from '../src/shared/report'
import { describeBatch } from '../src/shared/schedule'
import { runOfFirstFailure, type Step, type TestRun } from '../src/shared/steps'
import { bugFromFailure } from '../src/shared/test-bug'
import { matchesResult, resultOf } from '../src/shared/test-list'

const steps: Step[] = [{ action: 'abrir', url: 'https://loja.exemplo.com/' }, { action: 'ver-texto', value: 'Pedido enviado' }]
const past = (patch: Partial<PastRun> = {}): PastRun => ({ startedAt: '', durationMs: 1, ok: true, message: null, browser: 'chrome', environment: '', ...patch })

let store: Store
beforeEach(() => void (store = new Store(mkdtempSync(join(tmpdir(), 'execucao-')))))
afterEach(() => store.close())

/** Navegador embutido de mentira: cada tentativa lê o próximo resultado. */
function fake(plan: ('passa' | 'falha' | 'nao-abre')[], during: (attempt: number) => void = () => {}) {
  let attempt = -1
  const waits: unknown[] = []
  const networks: unknown[] = []
  const port = {
    viewport: { width: 1280, height: 720 },
    url: 'https://loja.exemplo.com/',
    busy: false,
    simulate: async () => {},
    withCleanSession: (work: () => Promise<unknown>) => work(),
    open: async (_url: string, _signal: AbortSignal, patience: number) => void waits.push(patience),
    evaluate: async () => plan[attempt] === 'passa',
    stillShot: async () => Buffer.from('tela'),
    failures: () => [],
    consoleErrors: () => [],
    screenshot: async () => Buffer.from(`tela ${attempt + 1}`),
    automate: async (_viewport: unknown, work: () => Promise<unknown>, network: string) => {
      networks.push(network)
      attempt++
      if (plan[attempt] === 'nao-abre') throw new Error('O navegador não abriu.')
      during(attempt + 1)
      return work()
    },
  }
  const progress: { attempt: number; attempts: number }[] = []
  const automation = new Automation(port as never, store, (event, payload) => void (event === 'testProgress' && progress.push(...(payload as never[]))), () => ({}) as never)
  return { automation, waits, networks, progress, attempts: () => attempt + 1 }
}
const add = (patch: Partial<Parameters<Store['addTest']>[0]> = {}) => store.addTest({ feature: 'Pedidos', name: 'Enviar pedido', steps, viewport: null, ...patch }).id
const quick = (patch: Parameters<Store['saveSettings']>[0] = {}) => store.saveSettings({ testBrowser: 'embutido', testWatch: false, stepWait: 3, ...patch })

it('a espera do ambiente vale mais que a geral, uma de cada vez', () => {
  const general = { stepWait: 6, pageWait: 30, environments: [{ name: 'Homologação', site: '', api: '', stepWait: 15 }] }
  expect(waitsIn({ ...general, environment: '' })).toEqual({ stepWait: 6, pageWait: 30 })
  expect(waitsIn({ ...general, environment: 'Homologação' })).toEqual({ stepWait: 15, pageWait: 30 })
})

it('o passo espera o tempo escolhido, e um sistema ocupado não passa do teto', async () => {
  vi.useFakeTimers()
  try {
    const ended: number[] = []
    // O fim é a última leitura da página.
    const watch = async (busy: boolean, step?: number) => {
      const driver = new Driver({ busy, evaluate: async () => (ended.push(Date.now()), false) } as never)
      if (step) driver.waits = { step, page: 30_000 }
      const started = Date.now()
      const done = driver.runAll([steps[1] as never], new AbortController().signal)
      await vi.advanceTimersByTimeAsync(120_000)
      expect((await done).failedStep).toBe(0)
      return Math.round((ended.at(-1)! - started) / 1000)
    }
    expect(await watch(false)).toBe(6)
    expect(await watch(true)).toBe(20)
    expect(await watch(false, 10_000)).toBe(10)
    expect(await watch(true, 60_000)).toBe(60)
  } finally {
    vi.useRealTimers()
  }
})

it('repete o que falhou, guarda uma execução só e a primeira falha', async () => {
  quick({ retries: 2, pageWait: 60 })
  const { automation, waits, progress } = fake(['falha', 'passa'])
  const id = add()
  const { lastRun } = await automation.runTest(id)
  expect(lastRun).toMatchObject({ ok: true, failedStep: null, message: null, attempts: 2, firstFailure: { failedStep: 1, failedPage: { url: 'https://loja.exemplo.com/' } } })
  expect(lastRun!.firstFailure!.message).toContain('Pedido enviado')
  expect(store.runs('')).toHaveLength(1)
  expect(store.testHistory()[id]).toMatchObject([{ ok: true, attempts: 2 }])
  expect(store.failureImage(id)).toBeNull()
  expect(store.failureImage(id, true)?.toString()).toBe('tela 1')
  expect(waits).toEqual([60_000, 60_000])
  expect(progress.map(({ attempt, attempts }) => `${attempt} de ${attempts}`)).toEqual(expect.arrayContaining(['1 de 1', '2 de 3']))
}, 20_000)

it('quando falha em todas, o resultado é o da última e a primeira continua guardada', async () => {
  quick({ retries: 1 })
  const { automation, attempts } = fake(['falha', 'falha', 'passa'])
  const id = add()
  expect((await automation.runTest(id)).lastRun).toMatchObject({ ok: false, failedStep: 1, attempts: 2, firstFailure: { failedStep: 1 } })
  expect(attempts()).toBe(2)
  expect(store.failureImage(id)?.toString()).toBe('tela 2')
  expect(store.failureImage(id, true)?.toString()).toBe('tela 1')
}, 20_000)

it('sem repetição, ou quando passa de primeira, nada muda no resultado', async () => {
  quick()
  const id = add()
  const once = (await fake(['falha', 'passa']).automation.runTest(id)).lastRun!
  expect(once.ok).toBe(false)
  quick({ retries: 3 })
  const good = (await fake(['passa']).automation.runTest(id)).lastRun!
  for (const run of [once, good]) for (const key of ['attempts', 'firstFailure', 'network']) expect(run).not.toHaveProperty(key)
}, 20_000)

it('não repete quando falta algo que só a pessoa resolve', async () => {
  quick({ retries: 3 })
  const secret = add({ steps: [{ action: 'preencher', target: { label: 'Senha', selectors: ['#senha'] }, value: '', secret: true }] })
  const one = fake(['falha', 'passa'])
  expect((await one.automation.runTest(secret)).lastRun).toMatchObject({ ok: false })
  expect(one.attempts()).toBe(1)
  const screen = add({ steps: [{ action: 'ver-tela', name: 'Carrinho', tolerance: 1 }] })
  const two = fake(['falha', 'passa'])
  expect((await two.automation.runTest(screen)).lastRun?.message).toContain('ainda não tem uma imagem aprovada')
  expect(two.attempts()).toBe(1)
}, 20_000)

it('interromper vale na repetição, e nada é gravado', async () => {
  quick({ retries: 3 })
  const id = add()
  const { automation, attempts } = fake(['falha', 'passa'], (attempt) => void (attempt === 2 && automation.stopTest(id)))
  await expect(automation.runTest(id)).rejects.toThrow('interrompida')
  expect(attempts()).toBe(2)
  expect(store.test(id).lastRun).toBeNull()
  expect(store.runs('')).toHaveLength(0)
}, 20_000)

it('se o navegador não abre para repetir, vale a falha já vista', async () => {
  quick({ retries: 3 })
  const { lastRun } = await fake(['falha', 'nao-abre']).automation.runTest(add())
  expect(lastRun).toMatchObject({ ok: false, failedStep: 1 })
  expect(lastRun).not.toHaveProperty('attempts')
}, 20_000)

it('o grupo conta como aprovado e diz quem só passou na repetição', async () => {
  quick({ retries: 1 })
  const id = add()
  const result = await fake(['falha', 'passa']).automation.runTests([{ id }])
  expect(result).toEqual({ passed: 1, failed: [], failedIds: [], retriedIds: [id] })
  expect(describeBatch(result)).toBe('O teste passou, só na repetição.')
  expect(describeBatch({ passed: 12, failed: [], retriedIds: [1] })).toBe('Os 12 testes passaram, 1 só na repetição.')
  expect(describeBatch({ passed: 10, failed: ['A', 'B'], retriedIds: [1] })).toBe('2 de 12 falharam: A; B. 1 passou só na repetição.')
}, 20_000)

it('a rede escolhida chega ao navegador e fica no resultado e no histórico', async () => {
  quick({ network: '3g' })
  const { automation, networks } = fake(['passa'])
  const id = add()
  expect((await automation.runTest(id)).lastRun?.network).toBe('3g')
  expect(networks).toEqual(['3g'])
  expect(store.testHistory()[id]![0]!.network).toBe('3g')
  expect(testReport(store.tests(), false)).toContain('Rede: 3G')
}, 20_000)

it('cada navegador só recebe a rede que aceita', () => {
  expect(networkIn('chrome', 'lenta')).toBe('lenta')
  expect(networkIn('firefox', 'lenta')).toBe('')
  expect(networkIn('webkit', 'sem-conexao')).toBe('sem-conexao')
  expect(networkIn('edge-aberto', 'sem-conexao')).toBe('')
  expect(networkRefused('firefox', '3g')).toBe('Rede voltou ao normal: o Firefox não aceita 3G.')
})

it('o passo de API sente a rede simulada, que o navegador não aplica nele', async () => {
  const { signal } = new AbortController()
  const send = vi.fn(async () => ({ status: 200, body: 'x'.repeat(5_000) }))
  await expect(inCondition('sem-conexao', signal, 1000, send)).rejects.toThrow('A condição Sem conexão está ligada.')
  expect(send).not.toHaveBeenCalled()
  const started = Date.now()
  await inCondition('lenta', signal, 5000, send)
  expect(Date.now() - started).toBeGreaterThanOrEqual(NETWORK_SPEED.lenta.latency + 90)
  await expect(inCondition('lenta', signal, 100, send)).rejects.toThrow('em 0.1 segundos')
  await expect(inCondition('lenta', AbortSignal.abort(new Error('parou')), 5000, send)).rejects.toThrow('parou')
})

it('instável é quem passou só na repetição, e a rede não conta como mudança', () => {
  expect(isUnstable([past({ attempts: 2 })])).toBe(true)
  expect(isUnstable([past({ ok: false, attempts: 3 })])).toBe(false)
  expect(resultChanges([past(), past({ ok: false, network: 'lenta' }), past(), past({ ok: false, network: 'lenta' })])).toBe(0)
  expect(attemptsText(past({ attempts: 2 }))).toBe('Passou na 2ª tentativa')
  expect(attemptsText({ ok: false, attempts: 3 })).toBe('Falhou nas 3 tentativas')
  const lastRun = { ok: true, attempts: 2 } as TestRun
  expect(resultOf({ lastRun }, [])).toBe('instavel')
  expect(matchesResult({ lastRun }, [], 'instavel')).toBe(true)
  const run = { id: 1, kind: 'teste', title: 'T', startedAt: '2026-12-24T12:00:00Z', durationMs: 1, ok: true, message: null, connector: null, model: null, costUsd: null, browser: 'chrome', testId: 1, attempts: 2, actions: [] } as never
  expect(summarize({ runs: [run], tests: [{ id: 1, name: 'T' } as never], bugs: [] }, 7, new Date('2026-12-24T13:00:00Z')).health).toMatchObject([{ failed: 0, unstable: true }])
})

const retried: TestRun = {
  startedAt: '2026-12-24T12:00:00.000Z', durationMs: 5, ok: true, failedStep: null, message: null, browser: 'chrome', environment: '', network: 'lenta', attempts: 2,
  firstFailure: { failedStep: 1, failedPart: 1, message: 'O texto não apareceu.', failedPage: { url: 'https://loja.exemplo.com/carrinho', viewport: { width: 1280, height: 720 } } },
}

it('a primeira falha vira um relato completo, mesmo com o teste aprovado', () => {
  const method = { name: 'Entrar', params: [], steps: [{ action: 'abrir', url: 'https://loja.exemplo.com/entrar' }, { action: 'ver-texto', value: 'Olá, Ana' }] as never }
  const test = { ...store.addTest({ feature: 'Pedidos', name: 'Enviar', viewport: null, steps: [steps[0]!, { action: 'usar', method: 'Entrar', values: {} }] }), lastRun: retried }
  const open = openMethods({ ...test, lastRun: runOfFirstFailure(retried) }, [method])
  expect(open.lastRun).toMatchObject({ ok: false, failedStep: 2 })
  expect(openMethods(test, [method]).lastRun?.firstFailure).toMatchObject({ failedStep: 2 })
  const { evidence } = bugFromFailure(open, [], { width: 1280, height: 720 })
  expect(evidence).toMatchObject({ network: 'lenta', pageUrl: 'https://loja.exemplo.com/carrinho', test: { message: 'O texto não apareceu.' } })
  expect(evidence.test!.steps).toHaveLength(3)
  expect(evidenceToMarkdown(evidence)).toContain('- Rede: Internet lenta')
  expect(testReport([test], false)).toContain('Passou na 2ª tentativa. Na 1ª, parou no passo 2: o texto não apareceu.')
})

it('a imagem e o vídeo da primeira falha saem junto com o resultado, e a cobertura do relato chega neles', () => {
  const id = add()
  const video = join(mkdtempSync(join(tmpdir(), 'video-')), 'a.webm')
  writeFileSync(video, 'webm')
  store.updateTest(id, { lastRun: retried }, null, null, { image: Buffer.from('primeira'), video })
  expect(store.failureVideo(id)).toBeNull()
  expect(store.failureVideo(id, true)?.toString()).toBe('webm')
  const evidence = { capturedAt: retried.startedAt, test: { id } } as never
  store.coverFailure(evidence, 'falha.png', () => Buffer.from('errada'))
  expect(store.failureImage(id, true)?.toString()).toBe('primeira')
  store.coverFailure(evidence, 'primeira-falha.png', () => Buffer.from('coberta'))
  expect(store.failureImage(id, true)?.toString()).toBe('coberta')
  store.updateTest(id, { lastRun: null })
  expect(store.failureImage(id, true)).toBeNull()
  expect(store.failureVideo(id, true)).toBeNull()
})

it('as tentativas e a primeira falha sobrevivem em um banco criado por uma versão anterior', () => {
  const dir = mkdtempSync(join(tmpdir(), 'antigo-'))
  new Store(dir).close()
  const old = new DatabaseSync(join(dir, 'sentinelqa.db'))
  const before = { startedAt: '2026-01-01T00:00:00.000Z', durationMs: 1, ok: false, failedStep: 1, message: 'Falhou.' }
  old.exec('ALTER TABLE tests DROP COLUMN examples; ALTER TABLE tests DROP COLUMN session; ALTER TABLE tests DROP COLUMN covers')
  old.prepare("INSERT INTO tests (feature, name, steps, viewport, last_run, created_at) VALUES ('Pedidos', 'Antigo', ?, 'null', ?, '')").run(JSON.stringify(steps), JSON.stringify(before))
  old.close()
  let next = new Store(dir)
  const { id, lastRun } = next.tests()[0]!
  expect(lastRun).toEqual(before)
  next.updateTest(id, { lastRun: retried }, null, null, { image: Buffer.from('primeira'), video: null })
  next.addRun({ kind: 'teste', title: 'Antigo', startedAt: retried.startedAt, durationMs: 5, ok: true, message: null, connector: null, model: null, costUsd: null, browser: 'chrome', testId: id, environment: '', attempts: 2, network: 'lenta', actions: [] })
  next.close()
  next = new Store(dir)
  expect(next.test(id).lastRun).toEqual(retried)
  expect(next.testHistory()[id]).toMatchObject([{ attempts: 2, network: 'lenta' }])
  expect(next.failureImage(id, true)?.toString()).toBe('primeira')
  next.close()
})

it('o histórico traz as últimas execuções de cada teste, da mais nova para a mais antiga', () => {
  const run = (testId: number | undefined, message: string) =>
    store.addRun({ startedAt: '2026-01-01T00:00:00Z', durationMs: 1, ok: false, message, browser: 'chrome', ...(testId && { testId }) } as never)
  for (let index = 1; index <= 30; index++) run(901, `a${index}`)
  run(undefined, 'agente')
  run(905, 'b1')
  run(901, 'a31')
  const history = store.testHistory()
  expect(history[901]!.slice(0, 2).map(({ message }) => message)).toEqual(['a31', 'a30'])
  expect(history[901]!.length).toBeLessThan(31)
  expect(history[905]!.map(({ message }) => message)).toEqual(['b1'])
})
