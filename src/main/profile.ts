import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { BROWSER_LABEL } from '../shared/browsers'
import { CONNECTOR_NAME } from '../shared/connectors'
import { checkExamples, dataNames, withoutSecrets } from '../shared/data'
import { checkEnvironments } from '../shared/environments'
import { bugToMarkdown } from '../shared/markdown'
import { maskEvidence, maskText } from '../shared/mask'
import { KEYS, METHODS, toGherkin, toPlaywright, type Step, type TestCase } from '../shared/steps'
import { DEFAULT_SETTINGS, SEVERITIES, type Bug, type Evidence, type Settings } from '../shared/types'
import { fileBase } from './exporter'
import type { Store } from './store'

const FORMAT = 1
const MAX_SIZE = 500 * 1024 * 1024
const DATA = 'perfil.json'
const PNG = [0x89, 0x50, 0x4e, 0x47]

const README = `Perfil do SentinelQA

- testes: cada teste em Gherkin (.feature) e em código Playwright (.spec.ts).
- bugs: cada bug em Markdown, com as capturas de tela.
- perfil.json: os dados que o SentinelQA lê ao importar este arquivo.

Chaves de API, tokens e senhas de teste não acompanham o perfil.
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
  for (const test of tests) {
    const base = `testes/${fileBase('teste', test.id, test.name)}`
    files[`${base}.feature`] = strToU8(toGherkin(test))
    files[`${base}.spec.ts`] = strToU8(toPlaywright(test, names))
  }
  for (const bug of bugs) {
    files[`bugs/${bug.id}/bug.md`] = strToU8(bugToMarkdown(bug, false))
    for (const { name } of bug.images) files[`bugs/${bug.id}/${name}`] = [new Uint8Array(store.image(bug.id, name)), { level: 0 }]
  }
  // A pasta do cofre, a última página e o agendamento só valem neste computador.
  const { vault: _vault, lastUrl: _lastUrl, schedule: _schedule, ...preferences } = settings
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
    testes: tests.map(({ feature, name, steps, examples, viewport, createdAt }) => ({ feature, name, steps, examples, viewport, createdAt })),
    especificacoes: store.knowledge().map(({ title, content }) => ({ title, content })),
    bugs,
  }
  files[DATA] = strToU8(JSON.stringify(data, null, 2))
  return zipSync(files)
}

function maskBug(bug: Bug): Bug {
  return { ...bug, title: maskText(bug.title), description: maskText(bug.description), evidence: maskEvidence(bug.evidence) }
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
      const tests = new Set(store.tests().map(testKey))
      for (const test of profile.tests) {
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
      // O texto pode ter sido mascarado na exportação. O instante da criação identifica o bug.
      const bugs = new Set(store.bugs().map(({ createdAt }) => createdAt))
      for (const bug of profile.bugs) {
        if (bugs.has(bug.createdAt)) continue
        const { id } = store.addBug({ evidence: bug.evidence, images: images.get(bug)! }, bug, bug.createdAt)
        added.push(id)
        for (const link of bug.links) store.addLink(id, link)
        summary.bugs++
      }
    })
  } catch (error) {
    for (const id of added) store.deleteBug(id)
    throw error
  }
  // O arquivo não traz senhas: as que já estão neste computador continuam.
  const saved = (environment: string, datum: string) =>
    environments.find(({ name }) => name === environment)?.data?.find(({ name, secret }) => secret && name === datum)?.value ?? ''
  const { settings } = profile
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
const target = object({ label: string, selectors: array(string) })
const webUrl = matching(/^https?:\/\//i)

const step: Check<Step> = (value, where) => {
  const source = record(value, where)
  const action = source['action']
  const text = (key: string) => string(source[key], where)
  switch (action) {
    case 'abrir':
      return { action, url: webUrl(source['url'], where) }
    case 'clicar':
    case 'ver-elemento':
      return { action, target: target(source['target'], where) }
    case 'preencher':
      return { action, target: target(source['target'], where), value: text('value'), ...(source['secret'] === true ? { secret: true } : {}) }
    case 'selecionar':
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
      }
    default:
      throw damaged(where)
  }
}

const baseEvidence = object({
  pageUrl: string,
  pageTitle: string,
  viewport,
  userAgent: string,
  capturedAt: string,
  element: nullable(
    object({ selector: string, tag: string, text: string, html: string, box: object({ x: number, y: number, width: number, height: number }), styles: map }),
  ),
  request: nullable(
    object({
      id: number, method: string, url: string, type: string, status: nullable(number), statusText: string, error: nullable(string),
      startedAt: string, durationMs: nullable(number), requestHeaders: map, requestBody: nullable(string), responseHeaders: map, responseBody: nullable(string),
    }),
  ),
  consoleErrors: array(string),
})
const testEvidence = object({ name: string, feature: string, steps: array(string), message: string, environment: string, example: nullable(string) })
const evidence: Check<Evidence> = (value, where) => {
  const test = record(value, where)['test']
  // O teste importado recebe outro número, então o relato não aponta para ele.
  return { ...baseEvidence(value, where), ...(test === undefined ? {} : { test: { id: 0, ...testEvidence(test, where) } }) }
}

const bug = object({
  id: number,
  title: string,
  description: string,
  severity: oneOf(SEVERITIES),
  evidence,
  images: array(object({ name: matching(/^[\w-]+\.png$/), label: string })),
  links: array(object({ target: oneOf(['jira', 'businessmap']), label: string, url: webUrl, createdAt: date })),
  createdAt: date,
})

const table = object({ columns: array(string), rows: array(array(string)) })
const testCase: Check<Pick<TestCase, 'feature' | 'name' | 'steps' | 'examples' | 'viewport' | 'createdAt'>> = (value, where) => {
  const test = object({ feature: string, name: string, steps: array(step), viewport: nullable(viewport), createdAt: date })(value, where)
  // Ausente em perfis de versões anteriores.
  const examples = record(value, where)['examples']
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
  return {
    settings: readSettings(source['preferencias']),
    tests: array(testCase)(source['testes'], 'teste'),
    knowledge: array(object({ title: string, content: string }))(source['especificacoes'], 'especificação'),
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
  const checks: { [K in keyof Settings]?: Check<Settings[K]> } = {
    mask: boolean,
    connector: oneOf(Object.keys(DEFAULT_SETTINGS.models) as (keyof typeof CONNECTOR_NAME & Settings['connector'])[]),
    models: texts(DEFAULT_SETTINGS.models),
    endpoints: texts(DEFAULT_SETTINGS.endpoints),
    viewport: nullable(viewport),
    testBrowser: oneOf(Object.keys(BROWSER_LABEL) as Settings['testBrowser'][]),
    testWindow: boolean,
    testLogin: boolean,
    environments: (item, where) => checkEnvironments(array(object({ name: string, site: string, api: string, data: (list, at) => (list === undefined ? [] : array(object({ name: string, value: string, secret: boolean }))(list, at)) }))(item, where)),
    environment: string,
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
  // Este endereço não aparece na tela, então não pode mudar por um arquivo.
  if (settings['endpoints']) (settings['endpoints'] as Settings['endpoints']).anthropic = DEFAULT_SETTINGS.endpoints.anthropic
  return settings
}
