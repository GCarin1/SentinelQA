import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { BROWSER_LABEL } from '../shared/browsers'
import { CONNECTOR_NAME } from '../shared/connectors'
import { checkExamples, dataNames, withoutSecrets } from '../shared/data'
import { pathParts } from '../shared/response'
import { checkSimulation, EFFECTS } from '../shared/simulate'
import { withoutDocuments } from '../shared/documents'
import { checkScreen, ELEMENT_STATUS, freeName, relink, type SiteScreen } from '../shared/screens'
import type { TestSession } from '../shared/session'
import { checkSuites, SUITE_GOALS } from '../shared/suites'
import { parseFolder, parseTags } from '../shared/tags'
import type { Lesson } from '../shared/lessons'
import type { DoubtText } from '../shared/doubts'
import { checkEnvironments } from '../shared/environments'
import { callMethod, checkMethodName, editedMethod, findMethod, isAppTest, type Method } from '../shared/methods'
import { bugToMarkdown } from '../shared/markdown'
import { maskEvidence, maskText } from '../shared/mask'
import { KEYS, METHODS, METHODS_FILE, methodsToPlaywright, STATES, toGherkin, toPlaywright, type LeafStep, type Step, type Target, type TestCase } from '../shared/steps'
import { BUG_STATUSES, DEFAULT_SETTINGS, SEVERITIES, type Bug, type Evidence, type Settings } from '../shared/types'
import { fileBase, visibleTest } from './exporter'
import type { Store } from './store'

/** A 2 trouxe métodos, a 3, simulações e comparação de telas, e a 4, telas guardadas: versões anteriores não sabem executar. */
const FORMAT = 4
const MAX_SIZE = 500 * 1024 * 1024
const DATA = 'perfil.json'
const PNG = [0x89, 0x50, 0x4e, 0x47]

const README = `Perfil do SentinelQA

- testes: cada teste em Gherkin (.feature) e em código Playwright (.spec.ts). Os métodos comuns ficam em metodos.ts.
- bugs: cada bug em Markdown, com as capturas de tela.
- perfil.json: os dados que o SentinelQA lê ao importar este arquivo.

As imagens aprovadas da comparação de telas ficam no computador em que foram aprovadas.
Chaves de API, tokens, senhas de teste e endereços de servidores de IA não acompanham o perfil.
`

/** Um arquivo só, legível fora do SentinelQA e sem credenciais. */
export function exportProfile(store: Store): Uint8Array {
  const settings = store.settings()
  // Uma captura que sumiu do disco não pode impedir a pessoa de levar o resto.
  const saved = store.bugs().map((bug) => ({ ...bug, images: bug.images.filter(({ name }) => store.hasImage(bug.id, name)) }))
  const bugs = settings.mask ? saved.map(maskBug) : saved
  const names = dataNames(settings.environments)
  const tests = store.tests().map((test) => withoutSecrets(test, names))
  const files: Zippable = { 'LEIA-ME.txt': strToU8(README) }
  const methods = store.methods()
  if (methods.length) {
    const safe = settings.mask ? withoutDocuments({ steps: [] }, methods) : { methods, names: [] }
    files[`testes/${METHODS_FILE}`] = strToU8(methodsToPlaywright(safe.methods, [...names, ...safe.names]))
  }
  for (const saved of tests) {
    // Os arquivos para ler seguem o mascaramento. O perfil.json leva o valor real, sem o qual o teste não rodaria no outro computador.
    const { test, names: known } = visibleTest(saved, methods, names, settings.mask)
    const base = `testes/${fileBase('teste', test.id, test.name)}`
    files[`${base}.feature`] = strToU8(toGherkin(test))
    // Um teste de aplicativo não tem código Playwright.
    if (!isAppTest(test, methods)) files[`${base}.spec.ts`] = strToU8(toPlaywright(test, known, methods))
  }
  for (const bug of bugs) {
    files[`bugs/${bug.id}/bug.md`] = strToU8(bugToMarkdown(bug, false))
    for (const { name } of bug.images) files[`bugs/${bug.id}/${name}`] = [new Uint8Array(store.image(bug.id, name)), { level: 0 }]
  }
  // A pasta do cofre, a última página, o agendamento e os servidores de IA só valem neste computador.
  const { vault: _vault, lastUrl: _lastUrl, schedule: _schedule, endpoints: _endpoints, claudeConnected: _claudeConnected, ideModels: _ideModels, ...preferences } = settings
  const data = {
    formato: FORMAT,
    exportadoEm: new Date().toISOString(),
    preferencias: {
      ...preferences,
      environments: settings.environments.map((item) => ({
        ...item,
        data: (item.data ?? []).map((datum) => (datum.secret ? { ...datum, value: '' } : datum)),
      })),
    },
    testes: tests.map(({ feature, name, steps, examples, tags, covers, folder, session, viewport, createdAt }) => ({ feature, name, steps, examples, tags, covers, folder, session, viewport, createdAt })),
    metodos: methods,
    telas: store.siteScreens(),
    duvidas: store.doubts().map(({ id: _id, ...doubt }) => (settings.mask ? maskDoubt(doubt) : doubt)),
    especificacoes: store.knowledge().map(({ title, content }) => ({ title, content })),
    aprendizados: store.lessons.list().map(({ title, content, origin, place }) => ({ title, content, origin, place })),
    bugs,
  }
  files[DATA] = strToU8(JSON.stringify(data, null, 2))
  return zipSync(files)
}

const maskDoubt = <T extends DoubtText>(doubt: T): T => ({
  ...doubt,
  title: maskText(doubt.title),
  expected: maskText(doubt.expected),
  actual: maskText(doubt.actual),
})

function maskBug(bug: Bug): Bug {
  return { ...bug, origin: bug.origin && { ...bug.origin, name: maskText(bug.origin.name) }, title: maskText(bug.title), description: maskText(bug.description), evidence: maskEvidence(bug.evidence) }
}

export interface ImportSummary {
  tests: number
  knowledge: number
  bugs: number
}

/** Lê o arquivo inteiro antes de gravar. O que já existe fica como está, e nada entra pela metade. */
export function importProfile(store: Store, file: Uint8Array): { summary: ImportSummary; settings: Partial<Settings> } {
  let size = 0
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(file, {
      filter: ({ name, originalSize }) => {
        if (name !== DATA && !/^bugs\/\d+\/[\w-]+\.png$/.test(name)) return false
        size += originalSize
        if (size > MAX_SIZE) throw new Error('grande')
        return true
      },
    })
  } catch {
    throw new Error(size > MAX_SIZE ? 'O perfil passa de 500 MB.' : 'Este arquivo não é um perfil do SentinelQA ou está danificado.')
  }
  const profile = readData(files[DATA])
  const images = new Map(
    profile.bugs.map((bug) => [
      bug,
      bug.images.map((image) => {
        const data = files[`bugs/${bug.id}/${image.name}`]
        if (!data || PNG.some((byte, index) => data[index] !== byte)) throw damaged(`captura do bug ${bug.id}`)
        return { ...image, dataUrl: `data:image/png;base64,${Buffer.from(data).toString('base64')}` }
      }),
    ]),
  )

  const summary: ImportSummary = { tests: 0, knowledge: 0, bugs: 0 }
  const { environments } = store.settings()
  const testKey = (test: Pick<TestCase, 'feature' | 'name' | 'steps' | 'viewport' | 'examples'>) => {
    const { steps, examples } = withoutSecrets(test, dataNames(environments))
    const table = examples ? [examples.columns, examples.rows] : null
    return JSON.stringify([test.feature, test.name, test.viewport && [test.viewport.width, test.viewport.height], steps.map((step) => Object.entries(step).sort()), table])
  }
  const added: number[] = []
  try {
    store.transaction(() => {
      importScreens(store, profile.screens)
      // Uma tela que já existia vale mais que a do arquivo.
      const screens = store.siteScreens()
      const renamed = importMethods(store, profile.methods.map((method) => ({ ...method, steps: relink(method.steps, screens) })))
      const tests = new Set(store.tests().map(testKey))
      for (const original of profile.tests) {
        const test = { ...original, steps: relink(original.steps, screens).map((step) => (step.action === 'usar' ? { ...step, method: renamed.get(step.method)! } : step)) }
        if (tests.has(testKey(test))) continue
        store.addTest(test, null, test.createdAt)
        summary.tests++
      }
      const docs = new Set(store.knowledge().map(({ title, content }) => JSON.stringify([title, content])))
      for (const { title, content } of profile.knowledge) {
        if (docs.has(JSON.stringify([title, content]))) continue
        store.saveKnowledge({ id: null, title, content })
        summary.knowledge++
      }
      const doubts = new Set(store.doubts().map(({ createdAt }) => createdAt))
      for (const doubt of profile.doubts) {
        if (!doubts.has(doubt.createdAt)) store.addDoubt(doubt, doubt.pageUrl, doubt.answer, doubt.createdAt)
      }
      // O texto pode ter sido mascarado na exportação. O instante da criação identifica o bug.
      const bugs = new Set(store.bugs().map(({ createdAt }) => createdAt))
      for (const bug of profile.bugs) {
        if (bugs.has(bug.createdAt)) continue
        const { id } = store.addBug({ evidence: bug.evidence, images: images.get(bug)! }, bug, { createdAt: bug.createdAt, origin: bug.origin, unseen: false })
        added.push(id)
        for (const link of bug.links) store.addLink(id, link)
        store.setBugStatus(id, bug.status)
        summary.bugs++
      }
    })
  } catch (error) {
    for (const id of added) store.deleteBugs([id])
    throw error
  }
  // Os arquivos entram depois do banco: eles não voltam atrás com a transação. Uma anotação com o mesmo título fica como está.
  const known = new Set(store.lessons.list().map(({ title }) => title))
  for (const { title, content, origin, place } of profile.lessons) {
    if (known.has(title) || !title.trim() || !content.trim()) continue
    if (origin === 'agente') store.lessons.learn({ title, content }, place.replace(/\s+/g, ' '))
    else store.lessons.save({ file: null, title, content })
    summary.knowledge++
  }
  // O arquivo não traz senhas: as que já estão neste computador continuam.
  const saved = (environment: string, datum: string) =>
    environments.find(({ name }) => name === environment)?.data?.find(({ name, secret }) => secret && name === datum)?.value ?? ''
  const { suites = [], ...settings } = profile.settings
  // Uma suíte deste computador vale mais que a do arquivo.
  const mine = store.settings().suites
  const newSuites = suites.filter(({ id, name }) => !mine.some((suite) => suite.id === id || suite.name === name))
  if (newSuites.length) store.saveSettings({ suites: [...mine, ...newSuites] })
  return {
    summary,
    settings: settings.environments
      ? {
          ...settings,
          environments: settings.environments.map((item) => ({
            ...item,
            data: (item.data ?? []).map((datum) => (datum.secret && !datum.value ? { ...datum, value: saved(item.name, datum.name) } : datum)),
          })),
        }
      : settings,
  }
}

/** Junta os métodos aos que já existem e devolve com que nome cada um ficou neste computador. */
/** O que já existe fica como está, e recebe só os elementos que faltam. */
function importScreens(store: Store, screens: SiteScreen[]): void {
  for (const screen of screens) {
    const saved = store.siteScreens()
    const known = saved.find(({ id }) => id === screen.id)
    if (!known) {
      store.saveSiteScreen({ ...screen, name: freeName(screen.name, saved.map(({ name }) => name)) })
      continue
    }
    const elements = [...known.elements]
    for (const element of screen.elements) {
      if (elements.some(({ id }) => id === element.id)) continue
      elements.push({ ...element, name: freeName(element.name, elements.map(({ name }) => name)) })
    }
    store.saveSiteScreen({ ...known, elements })
  }
}

function importMethods(store: Store, methods: Method[]): Map<string, string> {
  return new Map(
    methods.map((method) => {
      const saved = store.methods()
      const known = saved.find((item) => JSON.stringify([item.params, item.steps]) === JSON.stringify([method.params, method.steps]))
      if (known) return [method.name, known.name] as const
      let name = method.name
      for (let n = 2; findMethod(saved, name); n++) name = `${method.name} ${n}`
      store.addMethod({ ...method, name: checkMethodName(name, saved) })
      return [method.name, name] as const
    }),
  )
}

// ---- Validação ----
// O arquivo pode ter sido editado ou vir de outra pessoa: só passa o que tem a forma esperada.

const damaged = (where: string) => new Error(`O perfil está danificado (${where}). Nada foi importado.`)

type Check<T> = (value: unknown, where: string) => T
type Checked<S> = { [K in keyof S]: S[K] extends Check<infer T> ? T : never }

const string: Check<string> = (value, where) => {
  if (typeof value !== 'string') throw damaged(where)
  return value
}
const number: Check<number> = (value, where) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw damaged(where)
  return value
}
const date: Check<string> = (value, where) => {
  if (Number.isNaN(Date.parse(string(value, where)))) throw damaged(where)
  return value as string
}
const oneOf =
  <T extends string>(options: readonly T[]): Check<T> =>
  (value, where) => {
    if (!options.includes(value as T)) throw damaged(where)
    return value as T
  }
const matching =
  (pattern: RegExp): Check<string> =>
  (value, where) => {
    if (!pattern.test(string(value, where))) throw damaged(where)
    return value as string
  }
const nullable =
  <T>(check: Check<T>): Check<T | null> =>
  (value, where) =>
    value === null ? null : check(value, where)
const array =
  <T>(check: Check<T>): Check<T[]> =>
  (value, where) => {
    if (!Array.isArray(value)) throw damaged(where)
    return value.map((item, index) => check(item, `${where} ${index + 1}`))
  }
const record: Check<Record<string, unknown>> = (value, where) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw damaged(where)
  return value as Record<string, unknown>
}
const map: Check<Record<string, string>> = (value, where) =>
  Object.fromEntries(Object.entries(record(value, where)).map(([key, item]) => [key, string(item, where)]))
const object =
  <S extends Record<string, Check<any>>>(shape: S): Check<Checked<S>> =>
  (value, where) => {
    const source = record(value, where)
    return Object.fromEntries(Object.entries(shape).map(([key, check]) => [key, check(source[key], `${where}, ${key}`)])) as Checked<S>
  }

const viewport = object({ width: number, height: number })
const target: Check<Target> = (value, where) => {
  const { element } = record(value, where)
  return { ...object({ label: string, selectors: array(string) })(value, where), ...(element === undefined ? {} : { element: string(element, where) }) }
}
const webUrl = matching(/^https?:\/\//i)

const fieldPath: Check<string> = (value, where) => {
  if (!pathParts(string(value, where))) throw damaged(where)
  return value as string
}

const leafStep: Check<LeafStep> = (value, where) => {
  const source = record(value, where)
  const action = source['action']
  const text = (key: string) => string(source[key], where)
  switch (action) {
    case 'abrir':
      return { action, url: webUrl(source['url'], where) }
    case 'voltar':
    case 'recarregar':
      return { action }
    case 'ver-estado':
      return { action, target: target(source['target'], where), state: oneOf(STATES)(source['state'], where) }
    case 'voltar-tela':
      return { action }
    case 'abrir-app':
      return { action, app: text('app') }
    case 'tocar':
    case 'segurar':
    case 'rolar-ate':
    case 'clicar':
    case 'ver-elemento':
      return { action, target: target(source['target'], where) }
    case 'preencher':
      return { action, target: target(source['target'], where), value: text('value'), ...(source['secret'] === true ? { secret: true } : {}) }
    case 'selecionar':
    case 'ver-valor':
      return { action, target: target(source['target'], where), value: text('value') }
    case 'tecla':
      return { action, value: oneOf(KEYS)(source['value'], where) }
    case 'ver-texto':
    case 'nao-ver-texto':
    case 'ver-url':
      return { action, value: text('value') }
    case 'requisicao':
      return {
        action,
        method: oneOf(METHODS)(source['method'], where),
        url: text('url'),
        status: number(source['status'], where),
        ...(source['body'] === undefined ? {} : { body: text('body') }),
        ...(source['contains'] === undefined ? {} : { contains: text('contains') }),
        ...(source['headers'] === undefined ? {} : { headers: map(source['headers'], where) }),
        ...(source['fields'] === undefined ? {} : { fields: array(object({ path: fieldPath, value: string }))(source['fields'], where) }),
      }
    case 'simular': {
      const optional = <T>(key: string, check: Check<T>) => (source[key] === undefined ? {} : { [key]: check(source[key], where) })
      try {
        return { action, ...checkSimulation({ method: text('method'), url: text('url'), effect: oneOf(EFFECTS)(source['effect'], where), ...optional('status', number), ...optional('body', string), ...optional('seconds', number) }) }
      } catch {
        throw damaged(where)
      }
    }
    case 'parar-simulacao':
      return { action }
    case 'ver-tela':
      return { action, name: text('name'), tolerance: number(source['tolerance'], where), ...(source['ignore'] === undefined ? {} : { ignore: array(string)(source['ignore'], where) }) }
    default:
      throw damaged(where)
  }
}

const method: Check<Method> = (value, where) => {
  const read = object({ name: string, params: array(string), steps: array(leafStep) })(value, where)
  try {
    return editedMethod({ ...read, name: checkMethodName(read.name, []) }, read.steps)
  } catch {
    throw damaged(where)
  }
}

const siteScreen: Check<SiteScreen> = (value, where) => {
  const element = object({ id: string, name: string, kind: string, selectors: array(string), status: nullable(oneOf(ELEMENT_STATUS)), checkedAt: nullable(date) })
  try {
    return checkScreen(object({ id: string, name: string, url: string, elements: array(element) })(value, where), [])
  } catch {
    throw damaged(where)
  }
}

const steps =
  (methods: Method[]): Check<Step[]> =>
  (value, where) =>
    array<Step>((item, at) => {
      const source = record(item, at)
      if (source['action'] !== 'usar') return leafStep(item, at)
      try {
        return callMethod(methods, string(source['method'], at), map(source['values'], at))
      } catch {
        throw damaged(at)
      }
    })(value, where)

const request = object({
  id: number, method: string, url: string, type: string, status: nullable(number), statusText: string, error: nullable(string),
  startedAt: string, durationMs: nullable(number), requestHeaders: map, requestBody: nullable(string), responseHeaders: map, responseBody: nullable(string),
})
const baseEvidence = object({
  pageUrl: string,
  pageTitle: string,
  viewport,
  userAgent: string,
  capturedAt: string,
  element: nullable(
    object({ selector: string, tag: string, text: string, html: string, box: object({ x: number, y: number, width: number, height: number }), styles: map }),
  ),
  request: nullable(request),
  consoleErrors: array(string),
})
const testEvidence = object({ name: string, feature: string, steps: array(string), message: string, environment: string, example: nullable(string) })
const evidence: Check<Evidence> = (value, where) => {
  const { test, apis } = record(value, where)
  // O teste importado recebe outro número, então o relato não aponta para ele.
  return { ...baseEvidence(value, where), ...(apis === undefined ? {} : { apis: array(request)(apis, where) }), ...(test === undefined ? {} : { test: { id: 0, ...testEvidence(test, where) } }) }
}

const bug = object({
  id: number,
  title: string,
  description: string,
  severity: oneOf(SEVERITIES),
  // Ausente em perfis de versões anteriores.
  status: (value, where) => (value === undefined ? 'aberto' : oneOf(BUG_STATUSES)(value, where)),
  // Ausente em perfis de versões anteriores.
  origin: (value, where) => (value === undefined ? null : nullable(object({ run: string, name: string }))(value, where)),
  evidence,
  images: array(object({ name: matching(/^[\w-]+\.png$/), label: string })),
  links: array(object({ target: oneOf(['jira', 'businessmap']), label: string, url: webUrl, createdAt: date })),
  createdAt: date,
})

const table = object({ columns: array(string), rows: array(array(string)) })
const testCase = (methods: Method[]): Check<Pick<TestCase, 'feature' | 'name' | 'steps' | 'examples' | 'tags' | 'covers' | 'folder' | 'session' | 'viewport' | 'createdAt'>> => (value, where) => {
  // Ausentes em perfis de versões anteriores.
  const { examples, tags = [], covers = [], folder = '', session = '' } = record(value, where)
  const test = {
    ...object({ feature: string, name: string, steps: steps(methods), viewport: nullable(viewport), createdAt: date })(value, where),
    tags: parseTags(array(string)(tags, where).join(' ')),
    covers: array(object({ doc: string, rule: string }))(covers, where),
    folder: parseFolder(string(folder, where)),
    session: oneOf(['', 'limpa', 'atual'])(session, where) as TestSession,
  }
  if (examples === undefined || examples === null) return { ...test, examples: null }
  const parsed = table(examples, where)
  try {
    return { ...test, examples: checkExamples(parsed, test.steps) }
  } catch {
    throw damaged(where)
  }
}

function readData(file: Uint8Array | undefined) {
  let raw: unknown
  try {
    raw = JSON.parse(strFromU8(file!))
  } catch {
    throw new Error('Este arquivo não é um perfil do SentinelQA ou está danificado.')
  }
  const source = record(raw, DATA)
  if (number(source['formato'], 'formato') > FORMAT) throw new Error('Este perfil veio de uma versão mais nova. Atualize o SentinelQA e importe de novo.')
  // Métodos e dúvidas não existem em perfis de versões anteriores.
  const methods = array(method)(source['metodos'] ?? [], 'método')
  if (methods.some(({ name }, index) => findMethod(methods, name) !== methods[index])) throw damaged('método repetido')
  return {
    settings: readSettings(source['preferencias']),
    methods,
    // Ausentes em perfis de versões anteriores.
    screens: array(siteScreen)(source['telas'] ?? [], 'tela'),
    doubts: array(object({ title: string, document: string, expected: string, actual: string, pageUrl: string, answer: nullable(string), createdAt: date }))(source['duvidas'] ?? [], 'dúvida'),
    tests: array(testCase(methods))(source['testes'], 'teste'),
    knowledge: array(object({ title: string, content: string }))(source['especificacoes'], 'especificação'),
    lessons: array(object({ title: string, content: string, origin: oneOf(['agente', 'pessoa'] as Lesson['origin'][]), place: string }))(source['aprendizados'] ?? [], 'aprendizado'),
    bugs: array(bug)(source['bugs'], 'bug'),
  }
}

/** Preferência ausente ou inválida mantém a atual: um perfil de outra versão ainda serve. */
function readSettings(value: unknown): Partial<Settings> {
  const source = record(value, 'preferências')
  const texts = <T extends object>(shape: T): Check<T> => object(Object.fromEntries(Object.keys(shape).map((key) => [key, string]))) as unknown as Check<T>
  const boolean: Check<boolean> = (item, where) => {
    if (typeof item !== 'boolean') throw damaged(where)
    return item
  }
  // `endpoints` fica de fora: um arquivo de outra pessoa não escolhe para onde vão as evidências.
  const checks: { [K in keyof Settings]?: Check<Settings[K]> } = {
    mask: boolean,
    connector: oneOf(Object.keys(CONNECTOR_NAME) as Settings['connector'][]),
    // Uma conexão que ainda não existia quando o perfil foi exportado fica no padrão.
    models: (item, where) => texts(DEFAULT_SETTINGS.models)({ ...DEFAULT_SETTINGS.models, ...record(item, where) }, where),
    ideOnly: boolean,
    viewport: nullable(viewport),
    testBrowser: oneOf(Object.keys(BROWSER_LABEL) as Settings['testBrowser'][]),
    testWindow: boolean,
    testLogin: boolean,
    testProfile: boolean,
    appClear: boolean,
    environments: (item, where) => checkEnvironments(array(object({ name: string, site: string, api: string, data: (list, at) => (list === undefined ? [] : array(object({ name: string, value: string, secret: boolean }))(list, at)) }))(item, where)),
    environment: string,
    suites: (item, where) => checkSuites(array(object({ id: string, name: string, goal: oneOf(SUITE_GOALS), tags: array(string) }))(item, where)),
    jira: texts(DEFAULT_SETTINGS.jira),
    businessmap: texts(DEFAULT_SETTINGS.businessmap),
  }
  const settings: Record<string, unknown> = {}
  for (const [key, check] of Object.entries(checks)) {
    try {
      settings[key] = (check as Check<unknown>)(source[key], key)
    } catch {
      continue
    }
  }
  // O ambiente escolhido só vale junto com a lista de que ele faz parte.
  const environments = settings['environments'] as Settings['environments'] | undefined
  if (!environments) delete settings['environment']
  else if (!environments.some(({ name }) => name === settings['environment'])) settings['environment'] = ''
  return settings
}
