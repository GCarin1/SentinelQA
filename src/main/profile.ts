import { allImages, reportsOf } from '../shared/bug-merge'
import { NOTES, RESULTS, type ManualWork } from '../shared/manual'
import { BUG_SECTIONS } from '../shared/bug-template'
import { joinMaskFields, leftMaskFields } from '../shared/mask-fields'
import { LOCAL_PREFERENCES, NETWORKS, PREFERENCE_CHECKS, PREFERENCE_KEYS } from '../shared/preferences'
import { checkThemes, MAX_THEMES, THEMES } from '../shared/themes'
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { BROWSER_LABEL, isOpenBrowser } from '../shared/browsers'
import { CONNECTOR_NAME } from '../shared/connectors'
import { dataNames, withoutSecrets } from '../shared/data'
import { withoutDocuments } from '../shared/documents'
import { freeName, relink, type SiteScreen } from '../shared/screens'
import { checkSuites, foldName, SUITE_GOALS } from '../shared/suites'
import type { Lesson } from '../shared/lessons'
import type { DoubtText } from '../shared/doubts'
import { checkData, checkEnvironments, knownColor, knownPageWait, knownWait } from '../shared/environments'
import { checkMethodName, findMethod, isAppTest, type Method } from '../shared/methods'
import { bugToMarkdown } from '../shared/markdown'
import { maskItem, maskText } from '../shared/mask'
import { TAGS_CODE, TAGS_FILE, usesTags } from '../shared/analytics'
import { GENERATED, SECURITY_CODE, SECURITY_FILE, usesSecurity } from '../shared/security'
import { PAGE_CODE, PAGE_FILE } from '../shared/page-code'
import { ACCESSIBILITY_CODE, ACCESSIBILITY_FILE, usesAccessibility, METHODS_FILE, methodsToPlaywright, savedNames, toGherkin, toPlaywright, type TestCase } from '../shared/steps'
import { BUG_STATUSES, DEFAULT_SETTINGS, SEVERITIES, type Bug, type BugImage, type BugOrigin, type BugStatus, type Evidence, type Settings } from '../shared/types'
import { array, boolean, type Check, damaged, date, map, matching, method, nullable, optional, number, object, oneOf, record, siteScreen, string, testCase, viewport, webUrl } from './checks'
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
  const saved = store.bugs().map((bug) => {
    const here = ({ name }: BugImage) => store.hasImage(bug.id, name)
    return { ...bug, images: bug.images.filter(here), items: bug.items.map((item) => ({ ...item, images: item.images.filter(here) })) }
  })
  const bugs = settings.mask ? saved.map(maskBug) : saved
  const names = dataNames(settings.environments, settings.data)
  const tests = store.tests().map((test) => withoutSecrets(test, [...names, ...savedNames(store.methods())]))
  const files: Zippable = { 'LEIA-ME.txt': strToU8(README) }
  const methods = store.methods()
  if (methods.length) {
    const safe = settings.mask ? withoutDocuments({ steps: [] }, methods) : { methods, names: [] }
    files[`testes/${METHODS_FILE}`] = strToU8(methodsToPlaywright(safe.methods, [...names, ...safe.names], savedNames(tests)))
  }
  if (tests.some((test) => !isAppTest(test, methods))) files[`testes/${PAGE_FILE}`] = strToU8(PAGE_CODE)
  if (tests.some(({ steps }) => usesAccessibility(steps, methods)) || methods.some(({ steps }) => usesAccessibility(steps, [])))
    files[`testes/${ACCESSIBILITY_FILE}`] = strToU8(ACCESSIBILITY_CODE)
  if ([...tests, ...methods].some(({ steps }) => usesSecurity(steps, []))) files[`testes/${SECURITY_FILE}`] = strToU8(GENERATED + SECURITY_CODE)
  if ([...tests, ...methods].some(({ steps }) => usesTags(steps, []))) files[`testes/${TAGS_FILE}`] = strToU8(GENERATED + TAGS_CODE)
  for (const saved of tests) {
    // Os arquivos para ler seguem o mascaramento. O perfil.json leva o valor real, sem o qual o teste não rodaria no outro computador.
    const { test, names: known } = visibleTest(saved, methods, names, settings.mask)
    const base = `testes/${fileBase('teste', test.id, test.name)}`
    files[`${base}.feature`] = strToU8(toGherkin(test, settings.testStyle.keywords))
    // Um teste de aplicativo não tem código Playwright.
    if (!isAppTest(test, methods)) files[`${base}.spec.ts`] = strToU8(toPlaywright(test, known, methods))
  }
  for (const bug of bugs) {
    files[`bugs/${bug.id}/bug.md`] = strToU8(bugToMarkdown(bug, false))
    for (const { name } of allImages(bug)) files[`bugs/${bug.id}/${name}`] = [new Uint8Array(store.image(bug.id, name)), { level: 0 }]
  }
  // A pasta do cofre, a última página, o agendamento, os servidores de IA, os limites de gasto e os preços só valem neste computador.
  const { vault: _vault, lastUrl: _lastUrl, schedule: _schedule, endpoints: _endpoints, claudeConnected: _claudeConnected, ideModels: _ideModels, spendLimits: _spendLimits, prices: _prices, appHosts: _appHosts, project: _project, projects: _projects, ...others } = settings
  const preferences = Object.fromEntries(Object.entries(others).filter(([key]) => !LOCAL_PREFERENCES.some((name) => name === key)))
  const data = {
    formato: FORMAT,
    exportadoEm: new Date().toISOString(),
    preferencias: {
      ...preferences,
      data: settings.data.map((datum) => (datum.secret ? { ...datum, value: '' } : datum)),
      environments: settings.environments.map((item) => ({
        ...item,
        data: (item.data ?? []).map((datum) => (datum.secret ? { ...datum, value: '' } : datum)),
      })),
    },
    testes: tests.map(({ feature, name, steps, examples, tags, covers, folder, session, viewport, createdAt }) => ({ feature, name, steps, examples, tags, covers, folder, session, viewport, createdAt })),
    metodos: methods,
    telas: store.siteScreens(),
    duvidas: store.doubts().map(({ id: _id, ...doubt }) => (settings.mask ? maskDoubt(doubt) : doubt)),
    roteiros: store.manual.scripts().map(({ id: _id, ...script }) => script),
    trabalhosManuais: store.manual.works().map(({ id: _id, bugs: _bugs, ...work }) => (settings.mask ? (JSON.parse(JSON.stringify(work), (key, value) => (typeof value === 'string' && !/^(at|startedAt|finishedAt)$/.test(key) ? maskText(value) : value)) as typeof work) : work)),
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

const maskBug = (bug: Bug): Bug => ({ ...maskItem(bug), items: bug.items.map(maskItem) })

export interface ImportSummary {
  tests: number
  knowledge: number
  bugs: number
  /** Campos para mascarar que passaram do limite da lista. */
  maskLeft?: number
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
  const withData = (id: number, images: BugImage[]) =>
    images.map((image) => {
      const data = files[`bugs/${id}/${image.name}`]
      if (!data || PNG.some((byte, index) => data[index] !== byte)) throw damaged(`captura do bug ${id}`)
      return { ...image, dataUrl: `data:image/png;base64,${Buffer.from(data).toString('base64')}` }
    })
  const images = new Map(profile.bugs.map((bug) => [bug, { own: withData(bug.id, bug.images), items: bug.items.map((item) => ({ ...item, images: withData(bug.id, item.images) })) }]))

  const summary: ImportSummary = { tests: 0, knowledge: 0, bugs: 0 }
  const { environments, data: general } = store.settings()
  const testKey = (test: Pick<TestCase, 'feature' | 'name' | 'steps' | 'viewport' | 'examples'>) => {
    const { steps, examples } = withoutSecrets(test, dataNames(environments, general))
    const table = examples ? [examples.columns, examples.rows] : null
    return JSON.stringify([test.feature, test.name, test.viewport && [test.viewport.width, test.viewport.height], sorted(steps), table])
  }
  const added: number[] = []
  const extra: { id: number; names: string[] }[] = []
  try {
    store.transaction(() => {
      importScreens(store, profile.screens)
      // Uma tela que já existia vale mais que a do arquivo.
      const screens = store.siteScreens()
      const renamed = importMethods(store, profile.methods.map((method) => ({ ...method, steps: relink(method.steps, screens) })))
      const tests = new Set(store.tests().map(testKey))
      // O perfil traz do mais novo ao mais antigo, e a lista mostra primeiro o último a entrar.
      for (const original of profile.tests.toReversed()) {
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
      const scripts = new Set(store.manual.scripts().map(({ createdAt }) => createdAt))
      for (const { createdAt, ...text } of profile.scripts) if (!scripts.has(createdAt)) store.manual.addScript(text, createdAt)
      const works = new Set(store.manual.works().map(({ startedAt }) => startedAt))
      for (const work of profile.works) if (!works.has(work.startedAt)) store.manual.importWork(work)
      // O texto pode ter sido mascarado na exportação. O instante da criação identifica o bug.
      const holders = new Map(store.bugs().flatMap((bug) => reportsOf(bug).map(({ createdAt }) => [createdAt, bug.id] as const)))
      for (const bug of profile.bugs) {
        const items = images.get(bug)!.items.filter(({ createdAt }) => !holders.has(createdAt))
        const theirs = new Set(items.flatMap(({ links }) => links))
        const holder = holders.get(bug.createdAt)
        if (holder !== undefined) {
          // O bug já existe aqui, e pode ter ganhado itens depois da última importação.
          if (items.length) extra.push({ id: holder, names: store.importItems(holder, items, bug.links.filter(({ url }) => theirs.has(url))) })
          continue
        }
        const skipped = new Set(bug.items.flatMap(({ links }) => links).filter((url) => !theirs.has(url)))
        const { id } = store.addBug({ evidence: bug.evidence, images: images.get(bug)!.own }, bug, { items, createdAt: bug.createdAt, origin: bug.origin, unseen: false, ...(bug.missing && { missing: bug.missing }) })
        added.push(id)
        for (const link of bug.links) if (!skipped.has(link.url)) store.addLink(id, link)
        store.setBugStatus(id, bug.status)
        summary.bugs++
      }
    })
  } catch (error) {
    for (const id of added) store.deleteBugs([id])
    for (const { id, names } of extra) store.removeImages(id, names)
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
  const { suites = [], data = [], themes = [], ...settings } = profile.settings
  // Com um projeto aberto, a escrita dos testes e as metas são dele: um perfil não as troca.
  if (store.project) {
    delete settings.testStyle
    delete settings.goals
  }
  // Um tema deste computador fica como está. O do arquivo com o mesmo nome entra com outro.
  const myThemes = store.settings().themes
  const allThemes = [...myThemes]
  // O escolhido entra primeiro, para o limite não o deixar de fora.
  const wanted = [...themes].sort((a, b) => Number(b.id === settings.theme) - Number(a.id === settings.theme))
  for (const item of wanted) {
    if (allThemes.length < MAX_THEMES && !myThemes.some(({ id }) => id === item.id))
      allThemes.push({ ...item, name: freeName(item.name.trim(), [...THEMES, ...allThemes].map(({ name }) => name), 60) })
  }
  // Um arquivo só acrescenta campos: trocar a lista deixaria de cobrir o que já era coberto aqui.
  if (settings.maskFields) {
    const joined = joinMaskFields(store.settings().maskFields, settings.maskFields)
    const left = leftMaskFields(joined, settings.maskFields)
    if (left) summary.maskLeft = left
    settings.maskFields = joined
  }
  if (allThemes.length > myThemes.length) store.saveSettings({ themes: checkThemes(allThemes) })
  // O tema escolhido no arquivo pode não ter cabido.
  if (themes.some(({ id }) => id === settings.theme) && !allThemes.some(({ id }) => id === settings.theme)) delete settings.theme
  // Uma suíte deste computador vale mais que a do arquivo.
  const mine = store.settings().suites
  const newSuites = suites.filter(({ id, name }) => !mine.some((suite) => suite.id === id || foldName(suite.name) === foldName(name)))
  if (newSuites.length) store.saveSettings({ suites: [...mine, ...newSuites] })
  const newData = data.filter(({ name }) => !general.some((item) => item.name === name))
  if (newData.length) store.saveSettings({ data: [...general, ...newData] })
  if (!settings.environments) return { summary, settings }
  // Um ambiente deste computador fica como está e recebe só os dados que faltam nele.
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
  const incoming = settings.environments
  const merged = environments.map((item) => {
    const own = item.data ?? []
    const more = incoming.find(({ name }) => same(name, item.name))?.data ?? []
    return { ...item, data: [...own, ...more.filter(({ name }) => !own.some((datum) => datum.name === name))] }
  })
  const chosen = environments.find(({ name }) => same(name, settings.environment ?? ''))?.name
  return {
    summary,
    settings: {
      ...settings,
      ...(chosen && { environment: chosen }),
      environments: [...merged, ...incoming.filter(({ name }) => !environments.some((item) => same(item.name, name)))],
    },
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

/** O mesmo valor com as chaves em ordem: a ordem em que foram escritas não diferencia dois passos. */
const sorted = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sorted)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, item]) => [key, sorted(item)]))
}

function importMethods(store: Store, methods: Method[]): Map<string, string> {
  return new Map(
    methods.map((method) => {
      const saved = store.methods()
      const known = saved.find((item) => JSON.stringify(sorted([item.params, item.steps])) === JSON.stringify(sorted([method.params, method.steps])))
      if (known) return [method.name, known.name] as const
      let name = method.name
      for (let n = 2; findMethod(saved, name); n++) name = `${method.name} ${n}`
      store.addMethod({ ...method, name: checkMethodName(name, saved) })
      return [method.name, name] as const
    }),
  )
}

const request = object({
  id: number, method: string, url: string, type: string, status: nullable(number), statusText: string, error: nullable(string),
  startedAt: string, durationMs: nullable(number), requestHeaders: map, requestBody: nullable(string), responseHeaders: map, responseBody: nullable(string),
  requestCut: optional(boolean), responseCut: optional(boolean),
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
  network: optional(oneOf(NETWORKS)),
})
const testEvidence = object({ name: string, feature: string, steps: array(string), message: string, environment: string, example: nullable(string), rule: optional(string) })
const appEvidence = object({
  package: string, version: string, activity: string, device: string, steps: array(string), crash: nullable(string), notice: nullable(string),
  element: nullable(object({ kind: string, label: string, className: string, resourceId: string, description: string, text: string, locator: string, xpath: string, box: object({ x: number, y: number, width: number, height: number }) })),
})
const evidence: Check<Evidence> = (value, where) => {
  const { test, apis, app } = record(value, where)
  // O teste importado recebe outro número, então o relato não aponta para ele.
  return { ...baseEvidence(value, where), ...(apis === undefined ? {} : { apis: array(request)(apis, where) }), ...(test === undefined ? {} : { test: { id: 0, ...testEvidence(test, where) } }), ...(app === undefined ? {} : { app: appEvidence(app, where) }) }
}

const image = object({ name: matching(/^[\w-]+\.png$/), label: string })
const report = {
  title: string,
  description: string,
  severity: oneOf(SEVERITIES),
  // Ausente em perfis de versões anteriores.
  status: ((value, where) => (value === undefined ? 'aberto' : oneOf(BUG_STATUSES)(value, where))) as Check<BugStatus>,
  // Ausente em perfis de versões anteriores.
  origin: ((value, where) => (value === undefined ? null : nullable(object({ run: string, name: string }))(value, where))) as Check<BugOrigin | null>,
  evidence,
  // Ausente em perfis de versões anteriores.
  missing: optional(array(oneOf(BUG_SECTIONS))),
  images: array(image),
  createdAt: date,
}
const bugItem = object({ ...report, links: array(webUrl) })
const bug = object({
  ...report,
  id: number,
  links: array(object({ target: oneOf(['jira', 'businessmap']), label: string, url: webUrl, createdAt: date })),
  // Ausente em perfis de versões anteriores.
  items: (value, where) => (value === undefined ? [] : array(bugItem)(value, where)),
})

const script = object({ feature: string, title: string, before: string, steps: array(object({ action: string, expected: string })), createdAt: date })
const manualWork: Check<ManualWork> = (value, where) => {
  const common = { title: string, startedAt: date, finishedAt: nullable(date), environment: string }
  const kind = oneOf(['roteiro', 'sessao'])(record(value, where)['kind'], where)
  if (kind === 'roteiro')
    return { id: 0, kind, bugs: [], ...object({ ...common, script: number, feature: string, before: string, steps: array(object({ action: string, expected: string, result: nullable(oneOf(RESULTS)), note: string })) })(value, where) }
  return { id: 0, kind, bugs: [], ...object({ ...common, minutes: number, notes: array(object({ at: date, kind: oneOf(NOTES), text: string, url: string })), pages: array(string), calls: array(string), summary: string })(value, where) }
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
    scripts: array(script)(source['roteiros'] ?? [], 'roteiro'),
    works: array(manualWork)(source['trabalhosManuais'] ?? [], 'teste manual'),
    knowledge: array(object({ title: string, content: string }))(source['especificacoes'], 'especificação'),
    lessons: array(object({ title: string, content: string, origin: oneOf(['agente', 'pessoa'] as Lesson['origin'][]), place: string }))(source['aprendizados'] ?? [], 'aprendizado'),
    bugs: array(bug)(source['bugs'], 'bug'),
  }
}

/** Preferência ausente ou inválida mantém a atual: um perfil de outra versão ainda serve. */
function readSettings(value: unknown): Partial<Settings> {
  const source = record(value, 'preferências')
  const texts = <T extends object>(shape: T): Check<T> => object(Object.fromEntries(Object.keys(shape).map((key) => [key, string]))) as unknown as Check<T>
  // `endpoints` fica de fora: um arquivo de outra pessoa não escolhe para onde vão as evidências.
  const checks: { [K in keyof Settings]?: Check<Settings[K]> } = {
    mask: boolean,
    connector: oneOf(Object.keys(CONNECTOR_NAME) as Settings['connector'][]),
    // Uma conexão que ainda não existia quando o perfil foi exportado fica no padrão.
    models: (item, where) => texts(DEFAULT_SETTINGS.models)({ ...DEFAULT_SETTINGS.models, ...record(item, where) }, where),
    ideOnly: boolean,
    viewport: nullable(viewport),
    testBrowser: // O navegador aberto usa o login da pessoa: um arquivo não o escolhe por ela.
    oneOf((Object.keys(BROWSER_LABEL) as Settings['testBrowser'][]).filter((id) => !isOpenBrowser(id))),
    testWindow: boolean,
    testLogin: boolean,
    testProfile: boolean,
    appClear: boolean,
    theme: string,
    themes: (item, where) => checkThemes(array(object({ id: string, name: string, base: string, css: string }))(item, where)),
    environments: (item, where) => checkEnvironments(array(object({ name: string, site: string, api: string, color: knownColor, stepWait: knownWait, pageWait: knownPageWait, data: (list, at) => (list === undefined ? [] : array(object({ name: string, value: string, secret: boolean }))(list, at)) }))(item, where)),
    data: (item, where) => checkData(array(object({ name: string, value: string, secret: boolean }))(item, where), ''),
    environment: string,
    suites: (item, where) => checkSuites(array(object({ id: string, name: string, goal: oneOf(SUITE_GOALS), tags: array(string) }))(item, where)),
    jira: texts(DEFAULT_SETTINGS.jira),
    businessmap: texts(DEFAULT_SETTINGS.businessmap),
  }
  // As que só valem neste computador ficam como estão, mesmo que o arquivo as traga.
  for (const key of PREFERENCE_KEYS)
    if (!LOCAL_PREFERENCES.some((name) => name === key)) Object.assign(checks, { [key]: (item: unknown) => (PREFERENCE_CHECKS[key] as (value: unknown) => unknown)(item) })
  // Um campo que não serve não derruba os outros da lista.
  checks.maskFields = (item, where) => joinMaskFields([], array(string)(item, where))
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
