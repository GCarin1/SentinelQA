import type { Cause, Explanation, SeenAtFailure } from './failure'
import { describeTime, type PageTime } from './page-time'
import { fileStart, type TestFile } from './test-file'
import { pageImport } from './page-code'
import ACCEPTED from './accepted.ts?raw'
import { IMPACT_OF, wcagTags, type WcagLevel } from './accessibility'
import type { BrowserId } from './browsers'
import type { Cover } from './coverage'
import { secretHeader, type Examples } from './data'
import { locatorCode } from './locators'
import type { Method } from './methods'
import type { TestStyle } from './preferences'
import { LIMIT, reaches, PROBLEM_LEVELS, SECURITY_LIMIT, type Accepted, type Problem, type ProblemKind, type ProblemLevel } from './problems'
import type { NetworkCondition } from './preferences'
import { TAGS_IMPORT, usesTags, type TagCheck } from './analytics'
import { pathParts, type FieldCheck, type Kept } from './response'
import { describeSimulation, simulatedHeaders, type Simulation } from './simulate'
import { SECURITY_IMPORT, securityOptions, usesSecurity, type SecurityCheck } from './security'
import type { TestSession } from './session'
import type { AppEvidence, Viewport } from './types'

/** Elemento alvo: um nome para pessoas e seletores em ordem de preferência para o motor. */
export interface Target {
  label: string
  /** Formas de achar o elemento, da preferida para a última. Ver `locators.ts`. */
  selectors: string[]
  /** Elemento de uma tela guardada, de onde vêm o nome e os seletores. */
  element?: string
}

/** Situação de um campo ou botão que um teste pode conferir. */
export const STATES = ['desabilitado', 'habilitado', 'recusado'] as const
export type ElementState = (typeof STATES)[number]

/** O que a verificação de acessibilidade exige. */
export interface AccessibilityCheck {
  level: WcagLevel
  /** Gravidade a partir da qual o passo falha. */
  impact: ProblemLevel
  accepted?: Accepted[]
}

/** Passo cujo resultado é uma lista de problemas, que podem ser aceitos um a um. */
export const findsProblems = <T extends { action: string }>(step: T | undefined): step is Extract<T, { action: 'ver-acessibilidade' | 'ver-seguranca' }> =>
  step?.action === 'ver-acessibilidade' || step?.action === 'ver-seguranca'

/** Um passo que o motor executa. */
export type LeafStep =
  | { action: 'abrir'; url: string }
  | { action: 'voltar' }
  | { action: 'recarregar' }
  | { action: 'clicar'; target: Target }
  | { action: 'duplo-clique'; target: Target }
  | { action: 'passar-mouse'; target: Target }
  /** Pega o elemento com o mouse. O passo seguinte diz onde soltar. */
  | { action: 'arrastar'; target: Target }
  | { action: 'soltar'; target: Target }
  | { action: 'preencher'; target: Target; value: string; secret?: boolean }
  | { action: 'selecionar'; target: Target; value: string }
  /** O elemento é o campo de arquivo, ou o botão e o rótulo que o abrem. */
  | ({ action: 'enviar-arquivo'; target: Target } & TestFile)
  | { action: 'tecla'; value: string }
  | { action: 'ver-texto'; value: string }
  | { action: 'nao-ver-texto'; value: string }
  | { action: 'ver-elemento'; target: Target }
  /** O elemento contém o texto. */
  | { action: 'ver-valor'; target: Target; value: string }
  | { action: 'ver-estado'; target: Target; state: ElementState }
  | { action: 'ver-url'; value: string }
  | {
      action: 'requisicao'
      method: string
      url: string
      headers?: Record<string, string>
      body?: string
      status: number
      contains?: string
      fields?: FieldCheck[]
      /** Valores da resposta que os passos seguintes usam. */
      save?: Kept[]
    }
  | ({ action: 'simular' } & Simulation)
  | { action: 'parar-simulacao' }
  // Só em testes de aplicativo Android.
  | { action: 'abrir-app'; app: string }
  | { action: 'tocar'; target: Target }
  | { action: 'segurar'; target: Target }
  | { action: 'rolar-ate'; target: Target }
  | { action: 'voltar-tela' }
  /** Compara a tela com a imagem aprovada. A tolerância é a porcentagem de pontos que pode mudar. */
  | { action: 'ver-tela'; name: string; tolerance: number; ignore?: string[] }
  /** A página, ou só um elemento dela, atende à WCAG. */
  | ({ action: 'ver-acessibilidade' } & AccessibilityCheck)
  | ({ action: 'ver-acessibilidade'; target: Target } & AccessibilityCheck)
  /** A página não tem problema de segurança visível no que ela já recebeu. */
  | ({ action: 'ver-seguranca' } & SecurityCheck)
  /** Quanto a página aberta por último levou. */
  | ({ action: 'ver-tempo' } & PageTime)
  /** Um evento do Google Analytics foi enviado, com estes parâmetros. */
  | ({ action: 'ver-evento' } & TagCheck)

/** Chamada de um método guardado, com os valores deste teste. */
export interface UseStep {
  action: 'usar'
  method: string
  values: Record<string, string>
  /** Parâmetros que recebem senha. */
  secret?: string[]
  /** O método só confere, sem agir. */
  check?: boolean
}

export type Step = LeafStep | UseStep

const APP_ONLY = new Set<Step['action']>(['abrir-app', 'tocar', 'segurar', 'rolar-ate', 'voltar-tela'])
/** O que vale no celular. O resto depende de um navegador. */
const IN_APP = new Set<Step['action']>([...APP_ONLY, 'preencher', 'tecla', 'ver-texto', 'nao-ver-texto', 'ver-elemento', 'ver-valor', 'ver-estado', 'ver-evento'])

const appTarget = (step: Step): boolean => 'target' in step && step.target.selectors.some((selector) => selector.startsWith('app-'))

/** Passos que só existem em um aplicativo, pela ação ou pelo elemento. */
export const isAppStep = (step: Step): boolean => APP_ONLY.has(step.action) || appTarget(step)
export const worksInApp = (step: Step): boolean =>
  IN_APP.has(step.action) && (!('target' in step) || appTarget(step)) && !(step.action === 'ver-estado' && step.state === 'recusado')

/** Aplicativo que os passos, já com os métodos abertos, usam. Null em um teste de site. */
export function appOf(steps: Step[]): string | null {
  const open = steps.find((step) => step.action === 'abrir-app')
  return open?.action === 'abrir-app' ? open.app : null
}

export const KEYS = ['Enter', 'Tab', 'Escape', 'ArrowDown', 'ArrowUp'] as const
export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const

export interface TestCase {
  id: number
  feature: string
  name: string
  steps: Step[]
  /** Uma execução por linha. Ausente ou null executa uma vez. */
  examples?: Examples | null
  tags?: string[]
  /** Regras dos documentos que este teste confere. */
  covers?: Cover[]
  viewport: Viewport | null
  /** Pasta em que o teste aparece, como Cadastro/Clientes. */
  folder?: string
  /** Sessão em que o navegador começa. Ausente ou vazia decide pelo que o teste faz. */
  session?: TestSession
  createdAt: string
  lastRun: TestRun | null
}

export interface TestRun {
  startedAt: string
  durationMs: number
  ok: boolean
  /** Índice do passo que falhou. */
  failedStep: number | null
  /** Quando o passo é um método, o índice do passo dele que falhou. */
  failedPart?: number
  message: string | null
  /** Null quando rodou em um aparelho. */
  browser: BrowserId | null
  /** Celular em que um teste de aplicativo rodou. */
  device?: string
  /** Ausente ou vazio quando usou os endereços gravados. */
  environment?: string
  /** Rede simulada na execução. Ausente é a internet normal. */
  network?: NetworkCondition
  /** Quantas vezes o teste rodou até este resultado. Ausente é uma. */
  attempts?: number
  /** Por que o teste precisou repetir. A tela e o vídeo dela ficam guardados à parte. */
  firstFailure?: FailurePoint
  /** Índices das linhas de exemplo que falharam. */
  failedExamples?: number[]
  /** Página aberta no momento da falha. Ausente em execuções de versões anteriores. */
  failedPage?: { url: string; viewport: Viewport }
  /** O mesmo, em um teste de aplicativo. */
  failedApp?: Pick<AppEvidence, 'package' | 'version' | 'activity' | 'crash' | 'notice'> & { viewport: Viewport }
  /** O que a página mostrava na falha. Ausente em aplicativos e em execuções antigas. */
  seen?: SeenAtFailure
  /** O que a IA sugeriu para esta falha. */
  explained?: Explanation
  /** De onde veio a falha, segundo a pessoa. */
  cause?: Cause
  /** O que as verificações do teste encontraram, também quando ele passou. */
  problems?: Problem[]
  /** Endereço em que cada verificação rodou, sem os parâmetros, pelo passo. */
  checked?: { kind: ProblemKind; step: number; part?: number; url: string; /** Dia da base de bibliotecas. */ base?: string }[]
}

/** Onde e por que uma tentativa parou. */
export interface FailurePoint extends Pick<TestRun, 'failedPart' | 'failedExamples' | 'failedPage' | 'failedApp' | 'seen'> {
  failedStep: number
  message: string
}

/** A mensagem no meio de uma frase, sem a maiúscula do começo. */
export const midSentence = (message: string): string => message.replace(/^\p{Lu}(?=\p{Ll}| )/u, (letter) => letter.toLowerCase())

/** O resultado como se a execução tivesse parado na primeira falha. */
export const runOfFirstFailure = (run: TestRun): TestRun | null => {
  const { failedPart: _part, failedExamples: _examples, failedPage: _page, failedApp: _app, firstFailure, ...rest } = run
  return firstFailure ? { ...rest, ...firstFailure, ok: false } : null
}

const quote = (text: string) => `"${text.replace(/\s+/g, ' ').replace(/"/g, "'")}"`

/** O nome de um dado pode aparecer. A credencial escrita no passo, não. */
function visibleHeader(name: string, value: string): string {
  const found = secretHeader(name, value)
  return !found || /^<[^<>]+>$/.test(found.secret) ? value : `${found.scheme}a senha de teste`
}

export function describeStep(step: Step): string {
  switch (step.action) {
    case 'abrir':
      return `abro ${quote(step.url)}`
    case 'voltar':
      return 'volto para a página anterior'
    case 'recarregar':
      return 'recarrego a página'
    case 'clicar':
      return `clico em ${quote(step.target.label)}`
    case 'duplo-clique':
      return `dou um duplo clique em ${quote(step.target.label)}`
    case 'passar-mouse':
      return `passo o mouse sobre ${quote(step.target.label)}`
    case 'arrastar':
      return `arrasto ${quote(step.target.label)}`
    case 'soltar':
      return `solto em ${quote(step.target.label)}`
    case 'preencher':
      return `preencho ${quote(step.target.label)} com ${step.secret ? 'a senha de teste' : quote(step.value)}`
    case 'selecionar':
      return `seleciono ${step.value ? quote(step.value) : 'a opção vazia'} em ${quote(step.target.label)}`
    case 'enviar-arquivo':
      return `envio o arquivo ${quote(step.name)}${step.size ? `, com ${step.size.toLocaleString('pt-BR')} KB,` : ''} em ${quote(step.target.label)}`
    case 'tecla':
      return `pressiono a tecla ${quote(step.value)}`
    case 'ver-texto':
      return `vejo o texto ${quote(step.value)}`
    case 'nao-ver-texto':
      return `não vejo o texto ${quote(step.value)}`
    case 'ver-elemento':
      return `vejo o elemento ${quote(step.target.label)}`
    case 'ver-valor':
      return `vejo ${quote(step.value)} em ${quote(step.target.label)}`
    case 'ver-estado':
      return `vejo ${quote(step.target.label)} ${step.state}`
    case 'ver-url':
      return `o endereço contém ${quote(step.value)}`
    case 'requisicao':
      return [
        `a requisição ${step.method} ${quote(step.url)}`,
        ...Object.entries(step.headers ?? {}).map(([name, value]) => ` com o cabeçalho ${quote(`${name}: ${visibleHeader(name, value)}`)}`),
        step.body ? ` com o corpo ${quote(step.body)}` : '',
        ` retorna ${step.status}`,
        step.contains ? ` e contém ${quote(step.contains)}` : '',
        ...(step.fields ?? []).map(({ path, value }) => ` e o campo ${path} é ${quote(value)}`),
        ...(step.save ?? []).map(({ name, path }) => ` e guardo o campo ${path} como ${quote(name)}`),
      ].join('')
    case 'simular':
      return describeSimulation(step, quote)
    case 'abrir-app':
      return `abro o aplicativo ${quote(step.app)}`
    case 'tocar':
      return `toco em ${quote(step.target.label)}`
    case 'segurar':
      return `seguro ${quote(step.target.label)}`
    case 'rolar-ate':
      return `rolo até ${quote(step.target.label)}`
    case 'voltar-tela':
      return 'volto para a tela anterior'
    case 'parar-simulacao':
      return 'volto a usar as respostas reais'
    case 'ver-tela':
      return `a tela ${quote(step.name)} está igual à aprovada`
    case 'ver-acessibilidade':
      return `${'target' in step ? quote(step.target.label) : 'a página'} não tem problema de acessibilidade ${LIMIT[step.impact]}, no nível ${step.level} da WCAG`
    case 'ver-tempo':
      return describeTime(step)
    case 'ver-seguranca':
      return `a página não tem problema de segurança ${SECURITY_LIMIT[step.impact]}`
    case 'ver-evento':
      return `o evento do Analytics ${quote(step.event)} é enviado${step.params?.length ? ` com ${step.params.map(({ path, value }) => (value === '*' ? `${path} preenchido` : `${path} ${quote(value)}`)).join(', ')}` : ''}`
    case 'usar': {
      const values = Object.entries(step.values).map(([name, value]) => `${name}: ${step.secret?.includes(name) ? 'a senha de teste' : quote(value)}`)
      return `${step.check ? 'confiro' : 'executo'} ${quote(step.method)}${values.length ? ` (${values.join(', ')})` : ''}`
    }
  }
}

/** Passo que confere um resultado, em vez de agir. */
export const isCheck = (step: Step): boolean => (step.action === 'usar' ? step.check === true : /^(ver-|nao-ver|requisicao)/.test(step.action))

/** Idioma das palavras-chave do Gherkin. O texto dos passos é sempre em português. */
export type Keywords = TestStyle['keywords']
export const GHERKIN = {
  pt: { feature: 'Funcionalidade', scenario: 'Cenário', outline: 'Esquema do Cenário', examples: 'Exemplos', given: 'Dado que', when: 'Quando', then: 'Então', and: 'E' },
  en: { feature: 'Feature', scenario: 'Scenario', outline: 'Scenario Outline', examples: 'Examples', given: 'Given', when: 'When', then: 'Then', and: 'And' },
} as const satisfies Record<Keywords, Record<string, string>>

/** Separa a palavra-chave do começo de uma linha. Sem uma palavra conhecida, `word` é vazio. */
export function splitKeyword(line: string): { word: string; rest: string; language: Keywords } {
  for (const language of ['pt', 'en'] as const) {
    const { given, when, then, and } = GHERKIN[language]
    const word = [given, when, then, and].find((item) => line.startsWith(`${item} `))
    if (word) return { word, rest: line.slice(word.length + 1), language }
  }
  return { word: '', rest: line, language: 'pt' }
}

function keyword(step: Step): 'given' | 'when' | 'then' {
  if (step.action === 'abrir' || step.action === 'abrir-app' || step.action === 'simular') return 'given'
  return isCheck(step) ? 'then' : 'when'
}

/** Uma linha de Gherkin por passo, na mesma ordem dos passos. */
export function gherkinLines(steps: Step[], language: Keywords = 'pt'): string[] {
  let previous = ''
  return steps.map((step) => {
    const word = keyword(step)
    const line = `${GHERKIN[language][word === previous ? 'and' : word]} ${describeStep(step)}`
    previous = word
    return line
  })
}

type Scenario = Pick<TestCase, 'feature' | 'name' | 'steps' | 'viewport' | 'examples' | 'tags'>
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

export const scenarioKeyword = ({ examples }: Pick<TestCase, 'examples'>, language: Keywords = 'pt'): string =>
  GHERKIN[language][examples ? 'outline' : 'scenario']

function table({ columns, rows }: Examples): string[] {
  const lines = [columns, ...rows].map((row) => row.map((cell) => oneLine(cell).replace(/\\/g, '\\\\').replace(/\|/g, '\\|')))
  const widths = columns.map((_, index) => Math.max(...lines.map((row) => row[index]!.length)))
  return lines.map((row) => `      | ${row.map((cell, index) => cell.padEnd(widths[index]!)).join(' | ')} |`)
}

export function toGherkin(test: Scenario, language: Keywords = 'pt'): string {
  return [
    `# language: ${language}`,
    `${GHERKIN[language].feature}: ${oneLine(test.feature)}`,
    '',
    ...(test.tags?.length ? [`  ${test.tags.map((tag) => `@${tag}`).join(' ')}`] : []),
    `  ${scenarioKeyword(test, language)}: ${oneLine(test.name)}`,
    ...gherkinLines(test.steps, language).map((line) => `    ${line}`),
    ...(test.examples ? ['', `    ${GHERKIN[language].examples}:`, ...table(test.examples)] : []),
    '',
  ].join('\n')
}

const locator = (target: Target, js: (text: string) => string): string => locatorCode(target.selectors[0] ?? 'body', js)

/** Expressão que traz o valor de um nome escrito como <nome>, ou null quando o texto é literal. */
type Lookup = (name: string) => string | null

const SECRET = "process.env.SENHA_DE_TESTE ?? ''"
const fromEnvironment = (data: string[]): Lookup => (name) => (data.includes(name) ? `(process.env[${JSON.stringify(name)}] ?? '')` : null)

/** Texto do passo como expressão, com os dados no lugar dos nomes. */
export function expression(text: string, lookup: Lookup, json = false): string {
  const parts = text.split(/<([^<>]+)>/)
  if (!parts.some((part, index) => index % 2 === 1 && lookup(part) !== null)) return JSON.stringify(text)
  const code = parts.map((part, index) => {
    if (index % 2 === 0) return part && JSON.stringify(part)
    const value = lookup(part)
    if (value === null) return JSON.stringify(`<${part}>`)
    return json ? `JSON.stringify(${value}).slice(1, -1)` : value
  })
  return code.filter(Boolean).join(' + ')
}

/** Tamanho e conteúdo do arquivo de um passo, no código em TypeScript. */
export function fileOptions(file: TestFile, js: (text: string) => string): string {
  const start = fileStart(file)
  return `{ ${file.size ? `kb: ${file.size}, ` : ''}${'text' in start ? `texto: ${js(start.text)}` : `base64: ${JSON.stringify(start.base64)}`} }`
}

function codeOf(step: Step, lookup: Lookup, methods: Method[]): string[] {
  const js = (text: string, json = false) => expression(text, lookup, json)
  /** Uma senha escrita no passo não vai para o código: só o nome de um dado. */
  const secret = (value: string) => (js(value) === JSON.stringify(value) ? SECRET : js(value))
  switch (step.action) {
    case 'abrir':
      return [`await page.goto(${js(step.url)})`]
    case 'voltar':
      return ['await page.goBack()']
    case 'recarregar':
      return ['await page.reload()']
    case 'clicar':
      return [`await ${locator(step.target, js)}.click()`]
    case 'duplo-clique':
      return [`await ${locator(step.target, js)}.dblclick()`]
    case 'passar-mouse':
      return [`await ${locator(step.target, js)}.hover()`]
    case 'arrastar':
      return [`await ${locator(step.target, js)}.hover()`, 'await page.mouse.down()']
    case 'soltar':
      // Duas vezes: a página só reconhece o arrasto depois de o mouse andar. O item arrastado pode cobrir o destino.
      return [...Array<string>(2).fill(`await ${locator(step.target, js)}.hover({ force: true })`), 'await page.mouse.up()']
    case 'preencher':
      return [`await ${locator(step.target, js)}.fill(${step.secret ? secret(step.value) : js(step.value)})`]
    case 'selecionar':
      return [`await ${locator(step.target, js)}.selectOption(${js(step.value)})`]
    case 'enviar-arquivo':
      return [`await enviarArquivo(${locator(step.target, js)}, ${js(step.name)}, ${fileOptions(step, js)})`]
    case 'tecla':
      return [`await page.keyboard.press(${js(step.value)})`]
    case 'ver-texto':
      return [`await verTexto(page, ${js(step.value)})`]
    case 'nao-ver-texto':
      return [`await naoVerTexto(page, ${js(step.value)})`]
    case 'ver-elemento':
      return [`await expect(${locator(step.target, js)}).toBeVisible()`]
    case 'ver-valor':
      return [`await verValor(${locator(step.target, js)}, ${js(step.value)})`]
    case 'ver-estado':
      if (step.state !== 'recusado') return [`await expect(${locator(step.target, js)}).${step.state === 'habilitado' ? 'toBeEnabled' : 'toBeDisabled'}()`]
      return [`await expect.poll(() => ${locator(step.target, js)}.evaluate((el) => el.matches(${JSON.stringify(REFUSED)}))).toBe(true)`]
    case 'ver-url':
      return [`await expect.poll(() => page.url()).toContain(${js(step.value)})`]
    case 'requisicao': {
      const written = Object.entries(step.headers ?? {}).map(([name, value]) => {
        const found = secretHeader(name, value)
        const code = found && js(value) === JSON.stringify(value) ? `${found.scheme ? `${JSON.stringify(found.scheme)} + ` : ''}(${SECRET})` : js(value)
        return `${JSON.stringify(name)}: ${code}`
      })
      if (step.body && !Object.keys(step.headers ?? {}).some((name) => /^content-type$/i.test(name))) written.unshift(`'Content-Type': 'application/json'`)
      const read = (path: string) => `dados${(pathParts(path) ?? []).map((part) => `?.[${JSON.stringify(part)}]`).join('')}`
      const options = [`method: ${js(step.method)}`, ...(written.length ? [`headers: { ${written.join(', ')} }`] : []), ...(step.body ? [`data: ${js(step.body, true)}`] : [])]
      return [
        '{',
        `  const response = await page.request.fetch(${js(step.url)}, { ${options.join(', ')} })`,
        `  expect(response.status()).toBe(${step.status})`,
        ...(step.contains ? [`  expect(await response.text()).toContain(${js(step.contains)})`] : []),
        ...(step.fields?.length || step.save?.length
          ? [
              '  const dados = await response.json()',
              ...(!step.fields?.length ? [] : ["  const texto = (valor: unknown) => (typeof valor === 'object' && valor !== null ? JSON.stringify(valor) : String(valor))"]),
              ...(step.fields ?? []).map(({ path, value }) => `  expect(texto(${read(path)})).toBe(${js(value)})`),
              ...(step.save ?? []).map(({ name, path }) => `  guardar(page, ${JSON.stringify(name)}, ${read(path)})`),
            ]
          : []),
        '}',
      ]
    }
    case 'simular': {
      const { effect, method, status, body, seconds } = step
      const answer = {
        resposta: [`await route.fulfill({ status: ${status}, headers: ${JSON.stringify(simulatedHeaders(body, undefined))}${body ? `, body: ${js(body, true)}` : ''} })`],
        lenta: [`await new Promise((resolve) => setTimeout(resolve, ${(seconds ?? 0) * 1000}))`, 'await route.fallback()'],
        'sem-conexao': ['await route.abort()'],
      }[effect]
      return [
        `await page.route((url) => url.href.includes(${js(step.url)}), async (route) => {`,
        `  if (!['xhr', 'fetch'].includes(route.request().resourceType())${method ? ` || route.request().method() !== ${JSON.stringify(method)}` : ''}) return route.fallback()`,
        ...answer.map((line) => `  ${line}`),
        '})',
      ]
    }
    case 'parar-simulacao':
      return ["await page.unrouteAll({ behavior: 'ignoreErrors' })"]
    case 'ver-tela':
      return [
        `await expect(page).toHaveScreenshot(${JSON.stringify(`${step.name}.png`)}, { maxDiffPixelRatio: ${step.tolerance / 100}${
          step.ignore?.length ? `, mask: [${step.ignore.map((selector) => `page.locator(${JSON.stringify(selector)})`).join(', ')}]` : ''
        } })`,
      ]
    case 'ver-acessibilidade':
      return [`await verAcessibilidade(page, ${accessibilityOptions(step, 'target' in step ? locator(step.target, js) : null)})`]
    case 'ver-tempo':
      return [`await verTempo(page, '${step.metric}', ${step.limit})`]
    case 'ver-seguranca':
      return [`await verSeguranca(page, ${securityOptions(step)})`]
    case 'ver-evento':
      return [`await verEvento(page, ${tagArguments(step, js)})`]
    case 'abrir-app':
    case 'tocar':
    case 'segurar':
    case 'rolar-ate':
    case 'voltar-tela':
      throw new Error('Um teste de aplicativo é exportado só em Gherkin.')
    case 'usar': {
      const method = methods.find(({ name }) => name === step.method)
      if (!method) throw new Error(`O fluxo ${step.method} não existe mais.`)
      const ids = identifiers(method.params)
      const values = method.params.map((param) => {
        const value = step.values[param] ?? ''
        return `${ids.get(param)}: ${step.secret?.includes(param) ? secret(value) : js(value)}`
      })
      return [`await ${functionNames(methods).get(method.name)}(page${values.length ? `, { ${values.join(', ')} }` : ''})`]
    }
  }
}

/** O evento e os parâmetros que o código exportado confere. */
export const tagArguments = ({ event, params = [] }: TagCheck, js: (text: string) => string): string =>
  `${JSON.stringify(event)}${params.length ? `, [${params.map(({ path, value }) => `{ path: ${JSON.stringify(path)}, value: ${js(value)} }`).join(', ')}]` : ''}`

/** Opções da função do código exportado, com o mesmo nível, a mesma gravidade e os mesmos problemas aceitos. */
export function accessibilityOptions({ level, impact, accepted = [] }: AccessibilityCheck, element: string | null): string {
  const known = accepted.map(({ rule, elements, marks, reason, until }) => ({ regra: rule, elementos: elements, ...(marks ? { marcas: marks } : {}), motivo: reason, ...(until ? { ate: until } : {}) }))
  return `{ ${[
    `etiquetas: ${JSON.stringify(wcagTags(level))}`,
    `gravidades: ${JSON.stringify(PROBLEM_LEVELS.filter((item) => reaches(item, impact)).map((item) => IMPACT_OF[item]))}`,
    ...(element ? [`elemento: ${element}`] : []),
    ...(known.length ? [`aceitos: ${JSON.stringify(known)}`] : []),
  ].join(', ')} }`
}

/** Arquivo da verificação de acessibilidade no código exportado. */
export const ACCESSIBILITY_FILE = 'acessibilidade.ts'
const ACCESSIBILITY_IMPORT = `import { verAcessibilidade } from './${ACCESSIBILITY_FILE.replace('.ts', '')}'`
export const usesAccessibility = (steps: Step[], methods: Method[]): boolean =>
  steps.some((step) =>
    step.action === 'usar'
      ? methods.some(({ name, steps: inner }) => name === step.method && inner.some(({ action }) => action === 'ver-acessibilidade'))
      : step.action === 'ver-acessibilidade',
  )

export const ACCESSIBILITY_CODE = `// Gerado pelo SentinelQA a cada exportação. O que for mudado aqui é substituído.
import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page } from '@playwright/test'

export interface Verificacao {
  etiquetas: string[]
  gravidades: string[]
  /** Sem ele, confere a página inteira. */
  elemento?: Locator
  /** Problemas conhecidos. Em um elemento novo, ou depois da validade, voltam a falhar. */
  aceitos?: { regra: string; elementos: string[]; marcas?: string[]; motivo: string; ate?: string }[]
}

${ACCEPTED.trim()}

/** Encontra só parte dos problemas: teclado e leitor de tela ainda pedem um teste manual. */
export async function verAcessibilidade(page: Page, { etiquetas, gravidades, elemento, aceitos = [] }: Verificacao): Promise<void> {
  let verificador = new AxeBuilder({ page }).options({ iframes: false }).withTags(etiquetas)
  if (elemento) {
    // O axe não usa este atributo no endereço dos elementos, então a marca não muda o resultado.
    const caminho = await elemento.evaluate((el) => {
      const partes: string[] = []
      for (let no: Element | null = el; no; no = no.getRootNode() instanceof ShadowRoot ? (no.getRootNode() as ShadowRoot).host : null) {
        no.setAttribute('xmlns', \`alvo-\${partes.length}\`)
        partes.unshift(\`[xmlns="alvo-\${partes.length}"]\`)
      }
      return partes
    })
    verificador = verificador.include(caminho.length > 1 ? { fromShadowDom: caminho as [string, string, ...string[]] } : caminho[0]!)
  }
  const { violations } = await verificador.analyze()
  // A marca sai, para a próxima verificação não incluir também este elemento.
  await elemento?.evaluate((el) => {
    for (let no: Element | null = el; no; no = no.getRootNode() instanceof ShadowRoot ? (no.getRootNode() as ShadowRoot).host : null) no.removeAttribute('xmlns')
  })
  const agora = new Date()
  const hoje = [agora.getFullYear(), agora.getMonth() + 1, agora.getDate()].map((parte) => String(parte).padStart(2, '0')).join('-')
  const problemas = violations
    .filter(({ impact }) => gravidades.includes(impact ?? 'minor'))
    .flatMap(({ id, help, nodes }) => {
      const lugares = nodes.map(({ target, html }) => ({ place: placeOf(target as (string | string[])[]), mark: markOf(html) }))
      const validos = aceitos.filter(({ regra, ate }) => regra === id && (!ate || ate >= hoje)).map(({ elementos, marcas }) => ({ elements: elementos, marks: marcas }))
      const donos = matchAccepted(validos, lugares)
      return lugares.filter((_, indice) => donos[indice] === -1).map(({ place }) => \`\${id}: \${help} (\${place})\`)
    })
  expect(problemas, 'Problemas de acessibilidade').toEqual([])
}
`

/** Campo que o navegador ou o próprio sistema marcou como inválido. */
export const REFUSED = ':user-invalid, [aria-invalid="true"]'

const RESERVED =
  /^(?:page|expect|test|guardar|guardado|verTexto|naoVerTexto|verValor|verAcessibilidade|verSeguranca|vigiarSeguranca|verEvento|vigiarEventos|exemplo|exemplos|indice|response|process|arguments|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|enum|eval|export|extends|false|finally|for|function|if|import|in|instanceof|let|new|null|package|return|static|super|switch|this|throw|true|try|typeof|undefined|var|void|while|with|yield)$/

/** Um nome de JavaScript para cada texto, sem repetir. */
export function identifiers(texts: string[]): Map<string, string> {
  const taken = new Set<string>()
  return new Map(
    texts.map((text) => {
      const words = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/gi) ?? []
      const camel = words.map((word, index) => (index ? word[0]!.toUpperCase() : word[0]!.toLowerCase()) + word.slice(1)).join('')
      const base = !camel || /^\d/.test(camel) || RESERVED.test(camel) ? `_${camel}` : camel
      let name = base
      for (let n = 2; taken.has(name); n++) name = `${base}${n}`
      taken.add(name)
      return [text, name] as const
    }),
  )
}

const functionNames = (methods: Method[]) => identifiers(methods.map(({ name }) => name))

/** Arquivo que os testes exportados importam. Cada método aparece uma vez só no projeto. */
export const METHODS_FILE = 'metodos.ts'

/** Código que lê um valor guardado de uma resposta. */
const fromKept = (names: Set<string>): Lookup => (name) => (names.has(name) ? `guardado(page, ${JSON.stringify(name)})` : null)

/** Nomes que os passos guardam de uma resposta. */
export const savedNames = (items: { steps: Step[] }[]): string[] =>
  items.flatMap(({ steps }) => steps.flatMap((step) => (step.action === 'requisicao' ? (step.save ?? []).map(({ name }) => name) : [])))

/** `saved` são os nomes que o teste guarda antes de chamar o método. */
export function methodsToPlaywright(methods: Method[], data: string[] = [], saved: string[] = []): string {
  const names = functionNames(methods)
  const kept = fromKept(new Set([...saved, ...savedNames(methods)]))
  const environment = fromEnvironment(data)
  // Um método de aplicativo não tem código Playwright.
  const functions = methods.filter(({ steps }) => !steps.some(isAppStep)).map(({ name, params, steps }) => {
    const ids = identifiers(params)
    const list = [...ids.values()]
    const args = list.length ? `, { ${list.join(', ')} }: { ${list.map((id) => `${id}: string`).join('; ')} }` : ''
    const lines = steps.flatMap((step) => codeOf(step, (param) => ids.get(param) ?? kept(param) ?? environment(param), []))
    return [
      '',
      `/** ${oneLine(name).replaceAll('*/', '* /')} */`,
      `export async function ${names.get(name)}(page: Page${args}): Promise<void> {`,
      ...lines.map((line) => `  ${line}`),
      '}',
    ].join('\n')
  })
  const checks = functions.some((code) => /\bexpect[.(]/.test(code))
  const audits = functions.some((code) => code.includes('await verAcessibilidade('))
  return [
    '// Gerado pelo SentinelQA a cada exportação. O que for mudado aqui é substituído.',
    `import { ${checks ? 'expect, ' : ''}type Page } from '@playwright/test'`,
    ...pageImport(functions.join('\n')),
    ...(audits ? [ACCESSIBILITY_IMPORT] : []),
    ...(functions.some((code) => code.includes('await verSeguranca(')) ? [`import { verSeguranca } ${SECURITY_IMPORT}`] : []),
    ...(functions.some((code) => code.includes('await verEvento(')) ? [`import { verEvento } ${TAGS_IMPORT}`] : []),
    ...functions,
    '',
  ].join('\n')
}

/** `data` são os nomes de dados dos ambientes: no código exportado, eles vêm de variáveis de ambiente. */
export function toPlaywright(test: Scenario, data: string[] = [], methods: Method[] = []): string {
  const columns = test.examples?.columns ?? []
  const environment = fromEnvironment(data)
  const kept = fromKept(new Set(savedNames([test, ...methods])))
  const watched = usesSecurity(test.steps, methods)
  const tagged = usesTags(test.steps, methods)
  const checked = test.steps.some(({ action }) => action === 'ver-seguranca')
  const lines = test.steps.flatMap((step) => codeOf(step, (name) => (columns.includes(name) ? `exemplo[${JSON.stringify(name)}]` : (kept(name) ?? environment(name))), methods))
  const names = functionNames(methods)
  const checks = lines.some((line) => /\bexpect[.(]/.test(line))
  const used = [...new Set(test.steps.flatMap((step) => (step.action === 'usar' ? [names.get(step.method)!] : [])))]
  const tag = test.tags?.length ? `{ tag: ${JSON.stringify(test.tags.map((item) => `@${item}`))} }, ` : ''
  const body = (title: string) => [`test(${title}, ${tag}async ({ page }) => {`, ...(watched ? ['  vigiarSeguranca(page)'] : []), ...(tagged ? ['  vigiarEventos(page)'] : []), ...lines.map((line) => `  ${line}`), '})']
  return [
    `import { ${checks ? 'expect, ' : ''}test } from '@playwright/test'`,
    ...pageImport(lines.join('\n')),
    ...(used.length ? [`import { ${used.join(', ')} } from './${METHODS_FILE.replace('.ts', '')}'`] : []),
    ...(test.steps.some(({ action }) => action === 'ver-acessibilidade') ? [ACCESSIBILITY_IMPORT] : []),
    ...(watched ? [`import { ${checked ? 'verSeguranca, ' : ''}vigiarSeguranca } ${SECURITY_IMPORT}`] : []),
    ...(tagged ? [`import { ${test.steps.some(({ action }) => action === 'ver-evento') ? 'verEvento, ' : ''}vigiarEventos } ${TAGS_IMPORT}`] : []),
    '',
    ...(test.viewport ? [`test.use({ viewport: { width: ${test.viewport.width}, height: ${test.viewport.height} } })`, ''] : []),
    ...(test.examples ? rowsAsCode(test.examples, (name) => (/^(CPF|CNPJ)_DE_TESTE/.test(name) ? environment(name) : null)) : []),
    ...(test.examples
      ? ['for (const [indice, exemplo] of exemplos.entries()) {', ...body(`${JSON.stringify(`${oneLine(test.name)}, exemplo `)} + (indice + 1)`).map((line) => `  ${line}`), '}']
      : body(JSON.stringify(oneLine(test.name)))),
    '',
  ].join('\n')
}

function rowsAsCode({ columns, rows }: Examples, lookup: Lookup): string[] {
  const row = (cells: string[]) => `  {${columns.map((name, index) => `${JSON.stringify(name)}:${expression(cells[index] ?? '', lookup)}`).join(',')}},`
  return ['const exemplos = [', ...rows.map(row), ']', '']
}
