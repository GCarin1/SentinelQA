import { fieldSecrets, innerSecrets, isSecretName, mapTexts, secretColumns, swapInner, type Datum } from './data'
import { documentsIn, documentsOf, isCnpj, isCpf } from './documents'
import type { Environment } from './environments'
import { findMethod, isAppTest, type Method } from './methods'
import { DEFAULT_PREFERENCES, type Goals, type TestStyle } from './preferences'
import { checkScreen, linkConfirmed, proposeScreens, relink, type SiteScreen } from './screens'
import type { LeafStep, Step, TestCase } from './steps'
import type { Suite } from './suites'

/** Teste do projeto. A identidade não muda com o nome, a pasta nem o computador. */
export interface ProjectTest extends Omit<TestCase, 'id' | 'lastRun'> {
  uid: string
  /** Teste de que este foi copiado. */
  copyOf?: string
  /** O código é mantido por uma pessoa, fora da edição visual. */
  manual?: boolean
}
export interface ProjectMethod extends Method {
  uid: string
  manual?: boolean
}
export interface ProjectScreen extends SiteScreen {
  manual?: boolean
}

/** Fluxo que entra no sistema antes dos testes, com os valores que ele recebe. */
export interface ProjectLogin {
  method: string
  values: Record<string, string>
}

/** Tudo o que a pasta do projeto guarda. */
export interface ProjectContent {
  id: string
  name: string
  tests: ProjectTest[]
  screens: ProjectScreen[]
  methods: ProjectMethod[]
  suites: Suite[]
  environments: Environment[]
  /** Dados que valem em qualquer ambiente. */
  data: Datum[]
  login: ProjectLogin | null
  /** Ausentes enquanto ninguém escolheu: a pasta de quem não usa as opções não muda. */
  testStyle?: TestStyle
  goals?: Goals
}

const isDefault = (key: 'testStyle' | 'goals', value: unknown) => JSON.stringify(value) === JSON.stringify(DEFAULT_PREFERENCES[key])
/** Põe as opções no conteúdo do projeto. As que estão no padrão ficam de fora. */
export function withOptions(content: ProjectContent, patch: { testStyle?: TestStyle | undefined; goals?: Goals | undefined }): ProjectContent {
  const { testStyle, goals, ...rest } = { ...content, ...(patch.testStyle && { testStyle: patch.testStyle }), ...(patch.goals && { goals: patch.goals }) }
  return {
    ...rest,
    ...(testStyle && !isDefault('testStyle', testStyle) && { testStyle }),
    ...(goals && !isDefault('goals', goals) && { goals }),
  }
}

export const ITEM_KINDS = ['teste', 'tela', 'fluxo'] as const
export type ItemKind = (typeof ITEM_KINDS)[number]

/** Arquivo gerado que alguém alterou fora do aplicativo. */
export interface EditedFile {
  kind: ItemKind
  id: string
  name: string
  file: string
}
export interface DamagedFile {
  file: string
  message: string
}

/** Fluxo que recebe uma senha só, com os valores do primeiro teste que o usa. */
export function suggestLogin(tests: Pick<ProjectTest, 'steps' | 'createdAt'>[], methods: Method[]): ProjectLogin | null {
  for (const { steps } of [...tests].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const use = steps.find((step) => step.action === 'usar' && step.secret?.length === 1 && findMethod(methods, step.method))
    // Um valor de uma tabela de exemplos não existe fora do teste.
    if (use?.action === 'usar' && !isAppTest({ steps: [use] }, methods)) return { method: use.method, values: use.values }
  }
  return null
}

/** Fluxos que podem entrar no sistema: recebem uma senha, e algum teste diz com que valores. */
export const loginFlows = (tests: Pick<ProjectTest, 'steps' | 'createdAt'>[], methods: Method[]): string[] =>
  methods.filter((method) => suggestLogin(tests, [method])).map(({ name }) => name)

/** Aponta cada passo para um elemento de uma tela. No projeto, o roteiro não procura elementos na página. */
export function linkToScreens(content: ProjectContent, newId: () => string): ProjectContent {
  const methods = content.methods.map((method) => ({ ...method, steps: relink(method.steps, content.screens) }))
  const web = content.tests.map((test, id) => ({ ...test, id, steps: relink(test.steps, content.screens) }))
  const proposals = proposeScreens(web, methods, content.screens)
  const base = { ...content, methods, tests: content.tests.map((test, index) => ({ ...test, steps: web[index]!.steps })) }
  if (!proposals.length) return base
  const screens = [...content.screens]
  const confirmed = proposals.map(({ screen, name, url, elements }) => {
    const at = screens.findIndex(({ id }) => id === screen)
    const known: ProjectScreen = screens[at] ?? { id: newId(), name, url, elements: [] }
    const added = elements
      .filter(({ id }) => id === null)
      .map(({ name, kind, selectors }) => ({ id: newId(), name, kind, selectors, status: null, checkedAt: null }))
    const next = checkScreen(
      { ...known, elements: [...known.elements, ...added] },
      screens.filter(({ id }) => id !== known.id),
    ) as ProjectScreen
    if (at < 0) screens.push(next)
    else screens[at] = next
    return next
  })
  const linked = linkConfirmed(web, methods, confirmed)
  return {
    ...base,
    screens,
    methods: base.methods.map((method) => ({ ...method, steps: linked.methods.get(method.name) ?? method.steps })),
    tests: base.tests.map((test, index) => ({ ...test, steps: linked.tests.get(index) ?? test.steps })),
  }
}

/** Uma senha curta e comum, como admin, só é trocada onde é senha. */
const distinctive = (value: string) => value.length >= 6 || (value.length >= 4 && /[^\p{L}]/u.test(value))
const literals = (value: string) => value.split(/<[^<>]+>/).filter((part) => part.trim())
/**
 * Troca senhas, tokens, CPF e CNPJ pelo nome de um dado. O valor fica em `data`, marcado como secreto, e não vai para a pasta.
 * Um valor já conhecido continua com o mesmo nome.
 */
export function protect(content: ProjectContent): ProjectContent {
  const data = [...content.data].map((item) =>
    item.secret || (!isSecretName(item.name) && !documentsIn(item.value).length) ? item : { ...item, secret: true },
  )
  const environments = content.environments.map((item) => ({
    ...item,
    data: (item.data ?? []).map((datum) =>
      datum.secret || (!isSecretName(datum.name) && !documentsIn(datum.value).length) ? datum : { ...datum, secret: true },
    ),
  }))
  const taken = new Set([
    ...data.map(({ name }) => name),
    ...environments.flatMap((item) => item.data.map(({ name }) => name)),
    ...content.methods.flatMap(({ params }) => params),
    ...content.tests.flatMap(({ examples }) => examples?.columns ?? []),
  ])
  const names = new Map(data.filter(({ secret, value }) => secret && value).map(({ name, value }) => [value, name]))
  const everywhere = new Set<string>()

  const nameFor = (value: string, base: string): string => {
    const known = names.get(value)
    if (known) return known
    let name = base
    for (let n = 2; taken.has(name); n++) name = `${base}_${n}`
    taken.add(name)
    names.set(value, name)
    data.push({ name, value, secret: true })
    return name
  }
  const learnSecret = (value: string, base = 'SENHA_DE_TESTE') => {
    for (const part of literals(value)) {
      nameFor(part, base)
      if (distinctive(part)) everywhere.add(part)
    }
  }
  const learnDocument = (value: string) => {
    const plain = value.replace(/[^\dA-Za-z]/g, '')
    nameFor(value, isCpf(plain) || (!isCnpj(plain) && plain.length <= 11) ? 'CPF_DE_TESTE' : 'CNPJ_DE_TESTE')
    everywhere.add(value)
  }
  const learn = (steps: Step[]) => {
    for (const step of steps) {
      fieldSecrets(step).forEach((value) => learnSecret(value, step.action === 'requisicao' ? 'TOKEN_DE_TESTE' : undefined))
      innerSecrets(step).forEach((value) => learnSecret(value))
    }
  }
  for (const { steps } of content.methods) {
    learn(steps)
    documentsOf({ steps }).forEach(learnDocument)
  }
  for (const test of content.tests) {
    learn(test.steps)
    const hidden = secretColumns(test)
    test.examples?.rows.forEach((row) => row.forEach((cell, index) => hidden.includes(test.examples!.columns[index]!) && learnSecret(cell)))
    documentsOf(test).forEach(learnDocument)
  }
  if (content.login) {
    const secret = new Set(
      content.tests.flatMap(({ steps }) =>
        steps.flatMap((step) => (step.action === 'usar' && step.method === content.login!.method ? (step.secret ?? []) : [])),
      ),
    )
    for (const [name, value] of Object.entries(content.login.values)) if (secret.has(name) || isSecretName(name)) learnSecret(value)
    documentsOf({ steps: [{ action: 'usar', method: '', values: content.login.values }] }).forEach(learnDocument)
  }
  if (!names.size) return { ...content, data, environments }

  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
  const wide = [...everywhere].sort((a, b) => b.length - a.length)
  const pattern = wide.length ? new RegExp(`(?<![\\p{L}\\d])(?:${wide.map(escape).join('|')})(?![\\p{L}\\d])`, 'gu') : null
  /** Troca em qualquer texto os valores que não se confundem com uma palavra comum. */
  const swap = (text: string): string =>
    pattern
      ? text
          .split(/(<[^<>]+>)/)
          .map((part, index) => (index % 2 ? part : part.replace(pattern, (found) => `<${names.get(found)!}>`)))
          .join('')
      : text
  /** O campo inteiro é secreto. */
  const whole = (text: string): string =>
    text
      .split(/(<[^<>]+>)/)
      .map((part, index) => (index % 2 || !part.trim() ? part : `<${names.get(part) ?? part}>`))
      .join('')
  // O nome do dado entra sem aspas no lugar de um número, para o corpo continuar com um número ao rodar.
  const cover = <S extends Step>(step: S): S => {
    if (step.action === 'usar') {
      return {
        ...step,
        values: Object.fromEntries(
          Object.entries(step.values).map(([name, value]) => [name, step.secret?.includes(name) ? whole(value) : swap(value)]),
        ),
      }
    }
    if (step.action === 'preencher' && step.secret) return { ...step, value: whole(step.value) }
    const next = mapTexts(swapInner(step, whole, String) as LeafStep, swap)
    if (next.action !== 'requisicao' || step.action !== 'requisicao' || !step.headers) return next as S
    const headers = Object.fromEntries(
      Object.entries(step.headers).map(([name, value]) => {
        const [secret] = fieldSecrets({ ...step, headers: { [name]: value } })
        return [name, secret ? value.slice(0, value.length - secret.length) + whole(secret) : swap(value)]
      }),
    )
    return { ...next, headers } as S
  }
  const label = <S extends Step>(step: S): S =>
    'target' in step && !step.target.element
      ? { ...step, target: { ...step.target, label: swap(step.target.label), selectors: step.target.selectors.map(swap) } }
      : step

  return {
    ...content,
    data,
    environments,
    screens: content.screens.map((screen) => ({
      ...screen,
      elements: screen.elements.map((element) => {
        const clean = element.selectors.filter((selector) => swap(selector) === selector)
        return { ...element, name: swap(element.name), selectors: clean.length ? clean : element.selectors.map(swap) }
      }),
    })),
    methods: content.methods.map((method) => ({ ...method, steps: method.steps.map((step) => label(cover(step))) })),
    tests: content.tests.map((test) => {
      const hidden = secretColumns(test)
      return {
        ...test,
        name: swap(test.name),
        feature: swap(test.feature),
        steps: test.steps.map((step) => label(cover(step))),
        ...(test.examples
          ? {
              examples: {
                ...test.examples,
                rows: test.examples.rows.map((row) =>
                  row.map((cell, index) => (hidden.includes(test.examples!.columns[index]!) ? whole(cell) : swap(cell))),
                ),
              },
            }
          : {}),
      }
    }),
    login: content.login && {
      ...content.login,
      values: Object.fromEntries(
        Object.entries(content.login.values).map(([name, value]) => [
          name,
          names.has(value) && !distinctive(value) && !isSecretName(name)
            ? value
            : names.has(value)
              ? `<${names.get(value)!}>`
              : swap(value),
        ]),
      ),
    },
  }
}
