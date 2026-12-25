import type { Environment } from './environments'
import { openMethods } from './methods'
import { locatorCode } from './locators'
import { PAGE_CHECKS } from './page-code'
import { pathParts } from './response'
import type { ProjectContent, ProjectMethod, ProjectScreen, ProjectTest } from './project'
import { startsClean } from './session'
import { TAGS_CODE, usesTags } from './analytics'
import { SECURITY_CODE, securityOptions, usesSecurity } from './security'
import { ACCESSIBILITY_CODE, expression, fileOptions, usesAccessibility, accessibilityOptions, tagArguments, identifiers, isAppStep, isCheck, type LeafStep, type Step, savedNames } from './steps'

// Código Playwright do projeto em pasta. O roteiro chama telas e fluxos; as telas e a base comum agem na página.

const text = (value: unknown) => JSON.stringify(value)
const oneLine = (value: string) => value.replace(/\s+/g, ' ').replaceAll('*/', '* /').trim()
const camel = (slug: string) => slug.replace(/-+(\w)/g, (_, letter: string) => letter.toUpperCase())

export const screenClass = (file: string): string => `Tela${camel(`-${file}`)}`
export const screenVariable = (file: string): string => `tela${camel(`-${file}`)}`
const TAKEN = /^(?:tela[A-Z].*|verAcessibilidade|verSeguranca|vigiarSeguranca|verEvento|vigiarEventos|navegador|dado|api|completar|linha|linhas|exemplo|indice|preparar)$/
export function flowFunction(file: string): string {
  const [name] = identifiers([file.replaceAll('-', ' ')]).values()
  return TAKEN.test(name!) ? `_${name}` : name!
}
/** Nome de cada elemento no código da tela. */
const elementNames = ({ elements }: ProjectScreen): Map<string, string> => {
  const ids = identifiers(elements.map(({ name }) => name))
  return new Map(elements.map(({ id, name }) => [id, ids.get(name) === 'constructor' ? '_constructor' : ids.get(name)!]))
}

/** Arquivo de cada tela e fluxo, sem a pasta nem a extensão. */
export interface Files {
  screens: Map<string, string>
  methods: Map<string, string>
}

interface Used {
  screens: Map<string, ProjectScreen>
  methods: Set<string>
  browser: boolean
  accessibility: boolean
  security: boolean
  tags: boolean
  data: Set<'dado' | 'api' | 'completar'>
  expect: boolean
}

/** Endereço dentro do sistema testado, sem o servidor, que muda com o ambiente. */
export function place(url: string, environments: Environment[]): { from: 'site' | 'api' | null; path: string } {
  const origin = /^https?:\/\/[^/?#<]+/i.exec(url)?.[0]
  if (!origin) return { from: null, path: url }
  const path = url.slice(origin.length) || '/'
  const is = (address: string) => address.toLowerCase() === origin.toLowerCase()
  if (environments.some(({ site }) => is(site))) return { from: 'site', path }
  return environments.some(({ api }) => is(api)) ? { from: 'api', path } : { from: null, path: url }
}

function writer(content: ProjectContent, files: Files, lookup: (name: string) => string | null) {
  const used: Used = { screens: new Map(), methods: new Set(), browser: false, accessibility: false, security: false, tags: false, data: new Set(), expect: false }
  const elements = new Map(content.screens.flatMap((screen) => screen.elements.map(({ id }) => [id, screen] as const)))
  const kept = new Set(savedNames([...content.tests, ...content.methods]))
  const known = new Set([...content.data, ...content.environments.flatMap(({ data }) => data ?? [])].map(({ name }) => name))
  const find = (name: string): string | null => {
    const local = lookup(name)
    if (local === null && kept.has(name)) {
      used.browser = true
      return `navegador.guardado(${text(name)})`
    }
    if (local !== null || !known.has(name)) return local
    used.data.add('dado')
    return `dado(${text(name)})`
  }
  const js = (value: string, json = false) => expression(value, find, json)
  const locator = (step: Extract<Step, { target: unknown }>): string => {
    const screen = elements.get(step.target.element ?? '')
    if (!screen) throw new Error(`O elemento ${step.target.label} não está em nenhuma tela.`)
    used.screens.set(screen.id, screen)
    return `${screenVariable(files.screens.get(screen.id)!)}.${elementNames(screen).get(step.target.element!)}`
  }
  const browser = (call: string) => {
    used.browser = true
    return [`await navegador.${call}`]
  }
  const url = (value: string) => {
    const { from, path } = place(value, content.environments)
    if (from !== 'api') return js(path)
    used.data.add('api')
    return `api + ${js(path)}`
  }
  const expects = (code: string) => {
    used.expect = true
    return [`await expect(${code}`]
  }
  const object = (entries: [string, string | null][]) =>
    `{ ${entries.flatMap(([key, code]) => (code === null ? [] : [`${key}: ${code}`])).join(', ')} }`

  const line = (step: Step): string[] => {
    switch (step.action) {
      case 'abrir':
        return browser(`abrir(${url(step.url)})`)
      case 'voltar':
        return browser('voltar()')
      case 'recarregar':
        return browser('recarregar()')
      case 'clicar':
        return [`await ${locator(step)}.click()`]
      case 'duplo-clique':
        return [`await ${locator(step)}.dblclick()`]
      case 'passar-mouse':
        return [`await ${locator(step)}.hover()`]
      case 'arrastar':
        return browser(`arrastar(${locator(step)})`)
      case 'soltar':
        return browser(`soltar(${locator(step)})`)
      case 'preencher':
        return [`await ${locator(step)}.fill(${js(step.value)})`]
      case 'selecionar':
        return [`await ${locator(step)}.selectOption(${js(step.value)})`]
      case 'enviar-arquivo':
        return browser(`enviarArquivo(${locator(step)}, ${js(step.name)}, ${fileOptions(step, js)})`)
      case 'tecla':
        return browser(`tecla(${js(step.value)})`)
      case 'ver-texto':
        return browser(`verTexto(${js(step.value)})`)
      case 'nao-ver-texto':
        return browser(`naoVerTexto(${js(step.value)})`)
      case 'ver-elemento':
        return expects(`${locator(step)}).toBeVisible()`)
      case 'ver-valor':
        return browser(`verValor(${locator(step)}, ${js(step.value)})`)
      case 'ver-estado':
        if (step.state === 'recusado') return browser(`verRecusado(${locator(step)})`)
        return expects(`${locator(step)}).${step.state === 'habilitado' ? 'toBeEnabled' : 'toBeDisabled'}()`)
      case 'ver-url':
        return browser(`verEndereco(${js(place(step.value, content.environments).path)})`)
      case 'ver-tela':
        return browser(`verTela(${text(step.name)}, ${step.tolerance / 100}${step.ignore?.length ? `, ${text(step.ignore)}` : ''})`)
      case 'ver-acessibilidade':
        used.accessibility = true
        return [`await verAcessibilidade(page, ${accessibilityOptions(step, 'target' in step ? locator(step) : null)})`]
      case 'ver-tempo':
        return browser(`verTempo('${step.metric}', ${step.limit})`)
      case 'ver-seguranca':
        used.security = true
        return [`await verSeguranca(page, ${securityOptions(step)})`]
      case 'ver-evento':
        used.tags = true
        return [`await verEvento(page, ${tagArguments(step, js)})`]
      case 'requisicao':
        return browser(
          `requisicao(${object([
            ['metodo', text(step.method)],
            ['endereco', url(step.url)],
            [
              'cabecalhos',
              step.headers
                ? `{ ${Object.entries(step.headers)
                    .map(([name, value]) => `${text(name)}: ${js(value)}`)
                    .join(', ')} }`
                : null,
            ],
            ['corpo', step.body ? js(step.body, true) : null],
            ['status', String(step.status)],
            ['contem', step.contains ? js(step.contains) : null],
            [
              'campos',
              step.fields?.length
                ? `[${step.fields.map(({ path, value }) => `{ caminho: ${text(pathParts(path) ?? [])}, valor: ${js(value)} }`).join(', ')}]`
                : null,
            ],
            ['guardar', step.save?.length ? `[${step.save.map(({ name, path }) => `{ nome: ${text(name)}, caminho: ${text(pathParts(path) ?? [])} }`).join(', ')}]` : null],
          ])})`,
        )
      case 'simular':
        return browser(
          `simular(${object([
            ['endereco', js(place(step.url, content.environments).path)],
            ['metodo', step.method ? text(step.method) : null],
            ['efeito', text(step.effect)],
            ['status', step.effect === 'resposta' ? String(step.status) : null],
            ['corpo', step.effect === 'resposta' && step.body ? js(step.body, true) : null],
            ['segundos', step.effect === 'lenta' ? String(step.seconds ?? 0) : null],
          ])})`,
        )
      case 'parar-simulacao':
        return browser('pararSimulacao()')
      case 'usar': {
        const method = content.methods.find(({ name }) => name === step.method)
        if (!method) throw new Error(`O fluxo ${step.method} não existe mais.`)
        used.methods.add(method.uid)
        const ids = identifiers(method.params)
        const values = method.params.map((param) => `${ids.get(param)}: ${js(step.values[param] ?? '')}`)
        return [`await ${flowFunction(files.methods.get(method.uid)!)}(page${values.length ? `, { ${values.join(', ')} }` : ''})`]
      }
      default:
        throw new Error('Um passo de aplicativo não tem código Playwright.')
    }
  }
  const imports = (up: string, watched = false, tagged = false) => {
    const by = (a: string, b: string) => (a < b ? -1 : 1)
    return [
      ...(used.accessibility ? [`import { verAcessibilidade } from '${up}core/acessibilidade'`] : []),
      ...(used.security || watched
        ? [`import { ${[...(used.security ? ['verSeguranca'] : []), ...(watched ? ['vigiarSeguranca'] : [])].join(', ')} } from '${up}core/seguranca'`]
        : []),
      ...(used.tags || tagged ? [`import { ${[...(used.tags ? ['verEvento'] : []), ...(tagged ? ['vigiarEventos'] : [])].join(', ')} } from '${up}core/eventos'`] : []),
      ...(used.data.size ? [`import { ${[...used.data].sort().join(', ')} } from '${up}data/dados'`] : []),
      ...[...used.methods]
        .map((uid) => files.methods.get(uid)!)
        .sort(by)
        .map((file) => `import { ${flowFunction(file)} } from '${up}flows/${file}'`),
      ...(used.browser ? [`import { Navegador } from '${up}pages/navegador'`] : []),
      ...[...used.screens.keys()]
        .map((id) => files.screens.get(id)!)
        .sort(by)
        .map((file) => `import { ${screenClass(file)} } from '${up}pages/${file}'`),
    ]
  }
  const declarations = () => [
    ...(used.browser ? ['const navegador = new Navegador(page)'] : []),
    ...[...used.screens.keys()]
      .map((id) => files.screens.get(id)!)
      .sort()
      .map((file) => `const ${screenVariable(file)} = new ${screenClass(file)}(page)`),
  ]
  return { used, lines: (steps: Step[]) => steps.flatMap(line), js, imports, declarations }
}

export function screenCode(screen: ProjectScreen, file: string): string {
  const names = elementNames(screen)
  const elements = screen.elements.filter(({ selectors }) => selectors[0] && !selectors[0].startsWith('app-'))
  return [
    `import type { ${elements.length ? 'Locator, ' : ''}Page } from '@playwright/test'`,
    '',
    `/** ${oneLine(screen.name)}${screen.url ? `: ${oneLine(screen.url)}` : ''} */`,
    `export class ${screenClass(file)} {`,
    '  constructor(readonly page: Page) {}',
    ...elements.flatMap(({ id, name, selectors }) => [
      '',
      `  /** ${oneLine(name)} */`,
      `  get ${names.get(id)}(): Locator {`,
      `    return ${locatorCode(selectors[0]!, text, 'this.page')}`,
      '  }',
    ]),
    '}',
    '',
  ].join('\n')
}

export function flowCode(method: ProjectMethod, content: ProjectContent, files: Files): string {
  const ids = identifiers(method.params)
  const { used, lines, imports, declarations } = writer(content, files, (name) => ids.get(name) ?? null)
  const body = lines(method.steps)
  const list = [...ids.values()]
  const args = list.length ? `, { ${list.join(', ')} }: { ${list.map((id) => `${id}: string`).join('; ')} }` : ''
  return [
    `import { ${used.expect ? 'expect, ' : ''}type Page } from '@playwright/test'`,
    ...imports('../'),
    '',
    `/** ${oneLine(method.name)} */`,
    `export async function ${flowFunction(files.methods.get(method.uid)!)}(page: Page${args}): Promise<void> {`,
    ...[...declarations(), ...body].map((line) => `  ${line}`),
    '}',
    '',
  ].join('\n')
}

export function testCode(test: ProjectTest, content: ProjectContent, files: Files, file: string): string {
  const columns = test.examples?.columns ?? []
  const { used, lines, imports, declarations } = writer(content, files, (name) =>
    columns.includes(name) ? `exemplo[${text(name)}]` : null,
  )
  const body = lines(test.steps)
  if (test.examples) used.data.add('completar')
  // O que a página recebe só fica guardado se a escuta começar antes de ela abrir.
  const watched = usesSecurity(test.steps, content.methods)
  const tagged = usesTags(test.steps, content.methods)
  const steps = [...(watched ? ['vigiarSeguranca(page)'] : []), ...(tagged ? ['vigiarEventos(page)'] : []), ...(test.examples ? ['const exemplo = completar(linha)'] : []), ...declarations(), ...body].map((line) => `  ${line}`)
  const tag = test.tags?.length ? `{ tag: ${text(test.tags.map((item) => `@${item}`))} }, ` : ''
  const block = (title: string) => [`test(${title}, ${tag}async ({ page }) => {`, ...steps, '})']
  const clean = content.login && startsClean(test.session ?? '', openMethods({ ...test, id: 0, lastRun: null }, content.methods).steps)
  const use = [
    ...(clean ? ['storageState: { cookies: [], origins: [] }'] : []),
    ...(test.viewport ? [`viewport: { width: ${test.viewport.width}, height: ${test.viewport.height} }`] : []),
  ]
  return [
    `import { ${used.expect ? 'expect, ' : ''}test } from '@playwright/test'`,
    ...(test.examples ? [`import linhas from '../../data/${file}.json'`] : []),
    ...imports('../../', watched, tagged),
    '',
    ...(use.length ? [`test.use({ ${use.join(', ')} })`, ''] : []),
    ...(test.examples
      ? [
          'for (const [indice, linha] of linhas.entries()) {',
          ...block(`${text(`${oneLine(test.name)}, exemplo `)} + (indice + 1)`).map((line) => `  ${line}`),
          '}',
        ]
      : block(text(oneLine(test.name)))),
    '',
  ].join('\n')
}

/** Entra uma vez antes dos testes e guarda a sessão fora do repositório. */
export function loginCode(content: ProjectContent, files: Files): string | null {
  const { login } = content
  const method = content.methods.find(({ name }) => name === login?.method)
  if (!login || !method || method.steps.some(isAppStep)) return null
  const { lines, imports, used } = writer(content, files, () => null)
  const body = lines([{ action: 'usar', method: method.name, values: login.values }])
  used.browser = true
  const last: LeafStep | undefined = method.steps.at(-1)
  return [
    "import { test as preparar } from '@playwright/test'",
    ...imports('../'),
    '',
    `preparar('entrar no sistema', async ({ page }) => {`,
    ...body.map((line) => `  ${line}`),
    `  await new Navegador(page).guardarSessao(${last && isCheck(last) ? '' : '{ esperar: true }'})`,
    '})',
    '',
  ].join('\n')
}

export const environmentVariable = (name: string): string =>
  `QA_${name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_|_$/g, '')
    .toUpperCase()}`

/** Nomes que cada pessoa preenche no próprio computador. */
export function envExample(content: ProjectContent): string {
  const secrets = new Set(
    [...content.data, ...content.environments.flatMap(({ data }) => data ?? [])].flatMap(({ name, secret }) =>
      secret ? [environmentVariable(name)] : [],
    ),
  )
  return [
    '# Copie este arquivo para .env e preencha. O .env não vai para o repositório.',
    `# Ambiente em que os testes rodam: ${content.environments.map(({ name }) => oneLine(name)).join(', ') || 'nenhum cadastrado'}`,
    'QA_AMBIENTE=',
    ...[...secrets].sort().map((name) => `${name}=`),
    '',
  ].join('\n')
}

// ---- Arquivos que são iguais em todo projeto ----

const BASE = `import { expect, type Locator, type Page } from '@playwright/test'

export interface Requisicao {
  metodo: string
  endereco: string
  cabecalhos?: Record<string, string>
  corpo?: string
  status: number
  contem?: string
  campos?: { caminho: (string | number)[]; valor: string }[]
  /** Valores da resposta para os passos seguintes. */
  guardar?: { nome: string; caminho: (string | number)[] }[]
}

export interface Simulacao {
  /** Trecho do endereço. */
  endereco: string
  metodo?: string
  efeito: 'resposta' | 'lenta' | 'sem-conexao'
  status?: number
  corpo?: string
  segundos?: number
}

${PAGE_CHECKS}
/** O navegador ou o próprio sistema marcou o campo como inválido. */
export async function verRecusado(elemento: Locator): Promise<void> {
  await expect.poll(() => elemento.evaluate((el) => el.matches(':user-invalid, [aria-invalid="true"]'))).toBe(true)
}

export async function requisicao(page: Page, { metodo, endereco, cabecalhos = {}, corpo, status, contem, campos = [], guardar: valores = [] }: Requisicao): Promise<void> {
  const headers = corpo && !Object.keys(cabecalhos).some((nome) => /^content-type$/i.test(nome)) ? { 'Content-Type': 'application/json', ...cabecalhos } : cabecalhos
  const resposta = await page.request.fetch(endereco, { method: metodo, headers, data: corpo })
  expect(resposta.status()).toBe(status)
  if (contem) expect(await resposta.text()).toContain(contem)
  if (!campos.length && !valores.length) return
  const dados: unknown = await resposta.json()
  const ler = (caminho: (string | number)[]) => caminho.reduce<unknown>((parte, chave) => (parte as Record<string | number, unknown> | null | undefined)?.[chave], dados)
  for (const { nome, caminho } of valores) guardar(page, nome, ler(caminho))
  for (const { caminho, valor } of campos) {
    const achado = ler(caminho)
    expect(typeof achado === 'object' && achado !== null ? JSON.stringify(achado) : String(achado)).toBe(valor)
  }
}

function tipoDe(corpo: string): string {
  try {
    JSON.parse(corpo)
    return 'application/json'
  } catch {
    return 'text/plain; charset=utf-8'
  }
}

export async function simular(page: Page, { endereco, metodo, efeito, status, corpo, segundos = 0 }: Simulacao): Promise<void> {
  await page.route(
    (url) => url.href.includes(endereco),
    async (route) => {
      const pedido = route.request()
      if (!['xhr', 'fetch'].includes(pedido.resourceType()) || (metodo && pedido.method() !== metodo)) return route.fallback()
      if (efeito === 'sem-conexao') return route.abort()
      if (efeito === 'lenta') {
        await new Promise((resolve) => setTimeout(resolve, segundos * 1000))
        return route.fallback()
      }
      await route.fulfill({ status, headers: { 'access-control-allow-origin': '*', ...(corpo ? { 'content-type': tipoDe(corpo) } : {}) }, body: corpo })
    },
  )
}

export async function guardarSessao(page: Page, arquivo: string, esperar: boolean): Promise<void> {
  const estado = async () => page.url() + JSON.stringify(await page.context().storageState())
  if (esperar) {
    // O fluxo termina em uma ação: espera a resposta do sistema, sem exigir uma tela conhecida.
    const antes = await estado()
    for (let vez = 0; vez < 25 && (await estado()) === antes; vez++) await page.waitForTimeout(200)
    await page.waitForLoadState('networkidle')
  }
  await page.context().storageState({ path: arquivo })
}
`

const BROWSER = `import { expect, type Locator, type Page } from '@playwright/test'
import * as base from '../core/pagina'

/** O que vale em qualquer tela do sistema. */
export class Navegador {
  constructor(readonly page: Page) {}

  async abrir(endereco: string): Promise<void> {
    await this.page.goto(endereco)
  }

  async voltar(): Promise<void> {
    await this.page.goBack()
  }

  async recarregar(): Promise<void> {
    await this.page.reload()
  }

  /** Envia um arquivo gerado na hora. O elemento é o campo, ou o botão e o rótulo que o abrem. */
  async enviarArquivo(elemento: Locator, nome: string, conteudo: base.Arquivo): Promise<void> {
    await base.enviarArquivo(elemento, nome, conteudo)
  }

  /** Pega o elemento com o mouse. O passo seguinte solta. */
  async arrastar(elemento: Locator): Promise<void> {
    await elemento.hover()
    await this.page.mouse.down()
  }

  async soltar(elemento: Locator): Promise<void> {
    // Duas vezes: a página só reconhece o arrasto depois de o mouse andar. O item arrastado pode cobrir o destino.
    await elemento.hover({ force: true })
    await elemento.hover({ force: true })
    await this.page.mouse.up()
  }

  async tecla(nome: string): Promise<void> {
    await this.page.keyboard.press(nome)
  }

  async verTexto(texto: string): Promise<void> {
    await base.verTexto(this.page, texto)
  }

  async naoVerTexto(texto: string): Promise<void> {
    await base.naoVerTexto(this.page, texto)
  }

  /** Falha quando a última página aberta passou do limite, em segundos. */
  async verTempo(medida: base.Medida, limite: number): Promise<void> {
    await base.verTempo(this.page, medida, limite)
  }

  async verEndereco(trecho: string): Promise<void> {
    await expect.poll(() => this.page.url()).toContain(trecho)
  }

  async verValor(elemento: Locator, valor: string): Promise<void> {
    await base.verValor(elemento, valor)
  }

  async verRecusado(elemento: Locator): Promise<void> {
    await base.verRecusado(elemento)
  }

  async verTela(nome: string, tolerancia: number, ignorar: string[] = []): Promise<void> {
    await expect(this.page).toHaveScreenshot(\`\${nome}.png\`, { maxDiffPixelRatio: tolerancia, mask: ignorar.map((seletor) => this.page.locator(seletor)) })
  }

  async requisicao(pedido: base.Requisicao): Promise<void> {
    await base.requisicao(this.page, pedido)
  }

  /** Valor que uma requisição anterior guardou. */
  guardado(nome: string): string {
    return base.guardado(this.page, nome)
  }

  async simular(simulacao: base.Simulacao): Promise<void> {
    await base.simular(this.page, simulacao)
  }

  async pararSimulacao(): Promise<void> {
    await this.page.unrouteAll({ behavior: 'ignoreErrors' })
  }

  async guardarSessao({ esperar = false }: { esperar?: boolean } = {}): Promise<void> {
    await base.guardarSessao(this.page, '.auth/sessao.json', esperar)
  }
}
`

const DATA = `import listaDeAmbientes from './ambientes.json'
import listaDeDados from './dados.json'

interface Dado {
  nome: string
  valor?: string
  segredo?: boolean
}
interface Ambiente {
  nome: string
  site: string
  api: string
  dados: Dado[]
}

// O .env guarda o que é de cada computador, como as senhas.
try {
  process.loadEnvFile('.env')
} catch {
  // Sem .env, valem as variáveis do sistema.
}

const ambientes = listaDeAmbientes as Ambiente[]
const gerais = listaDeDados as Dado[]
const escolhido = process.env['QA_AMBIENTE']
const ambiente = escolhido ? ambientes.find(({ nome }) => nome === escolhido) : ambientes[0]
if (escolhido && !ambiente) throw new Error(\`O ambiente \${escolhido} não está em data/ambientes.json.\`)

export const site = ambiente?.site
export const api = ambiente?.api || ambiente?.site || ''

const variavel = (nome: string) =>
  \`QA_\${nome.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '').toUpperCase()}\`

const achar = (nome: string) => ambiente?.dados.find((item) => item.nome === nome) ?? gerais.find((item) => item.nome === nome) ?? ambientes.flatMap(({ dados }) => dados).find((item) => item.nome === nome)

export function dado(nome: string): string {
  const valor = process.env[variavel(nome)] || achar(nome)?.valor
  if (valor === undefined) throw new Error(\`Preencha \${variavel(nome)} no arquivo .env.\`)
  return valor
}

/** Troca, em uma linha de exemplos, cada nome de dado escrito como <nome>. */
export const completar = <L extends Record<string, string>>(linha: L): L =>
  Object.fromEntries(Object.entries(linha).map(([coluna, texto]) => [coluna, texto.replace(/<([^<>]+)>/g, (literal, nome: string) => (achar(nome) ? dado(nome) : literal))])) as L
`

const PROJECTS = `import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { devices, type Project } from '@playwright/test'

/** Com um login definido, ele roda uma vez antes dos testes e a sessão é reaproveitada. */
const entra = existsSync(join(__dirname, '..', 'tests', 'entrar.setup.ts'))

export const projetos: Project[] = [
  ...(entra ? [{ name: 'entrar', testMatch: /entrar\\.setup\\.ts$/ }] : []),
  {
    name: 'chromium',
    use: { ...devices['Desktop Chrome'], ...(entra ? { storageState: '.auth/sessao.json' } : {}) },
    ...(entra ? { dependencies: ['entrar'] } : {}),
  },
]
`

export const ACCESSIBILITY_CORE = 'core/acessibilidade.ts'
/** A verificação de acessibilidade só existe no projeto que a usa, porque pede uma dependência a mais. */
export const SECURITY_CORE = 'core/seguranca.ts'
export const securityCore = ({ tests, methods }: ProjectContent): Record<string, string> =>
  [...tests, ...methods].some(({ steps }) => usesSecurity(steps, [])) ? { [SECURITY_CORE]: SECURITY_CODE } : {}

export const TAGS_CORE = 'core/eventos.ts'
export const tagsCore = ({ tests, methods }: ProjectContent): Record<string, string> =>
  [...tests, ...methods].some(({ steps }) => usesTags(steps, [])) ? { [TAGS_CORE]: TAGS_CODE } : {}

export const accessibilityCore = ({ tests, methods }: ProjectContent): Record<string, string> =>
  [...tests, ...methods].some(({ steps }) => usesAccessibility(steps, [])) ? { [ACCESSIBILITY_CORE]: ACCESSIBILITY_CODE.slice(ACCESSIBILITY_CODE.indexOf('\n') + 1) } : {}

/** Acrescenta a dependência ao package.json, sem mexer no resto. Null quando não há o que mudar. */
export function withAccessibility(source: string): string | null {
  try {
    const all = JSON.parse(source) as Record<string, Record<string, string>>
    if (all['devDependencies']?.['@axe-core/playwright'] || all['dependencies']?.['@axe-core/playwright']) return null
    const list = { ...all['devDependencies'], '@axe-core/playwright': '^4.14.1' }
    const sorted = Object.fromEntries(Object.entries(list).sort(([a], [b]) => (a < b ? -1 : 1)))
    return `${JSON.stringify({ ...all, devDependencies: sorted }, null, /^[ \t]+/m.exec(source)?.[0] ?? 2)}\n`
  } catch {
    // Um package.json que a pessoa está editando fica como está.
    return null
  }
}

/** Base comum: o aplicativo atualiza, a pessoa não precisa mexer. */
export const COMMON: Record<string, string> = {
  'core/pagina.ts': BASE,
  'core/projetos.ts': PROJECTS,
  'pages/navegador.ts': BROWSER,
  'data/dados.ts': DATA,
}

/** Arquivos da raiz. O aplicativo cria uma vez, e depois eles são da pessoa. */
export function rootFiles(name: string, slug: string, workflow: boolean): Record<string, string> {
  return {
    'playwright.config.ts': `import { defineConfig } from '@playwright/test'
import { projetos } from './core/projetos'
import { site } from './data/dados'

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: site, trace: 'retain-on-failure' },
  projects: projetos,
})
`,
    'package.json': `${JSON.stringify(
      {
        name: slug,
        version: '1.0.0',
        private: true,
        scripts: { test: 'playwright test', tipos: 'tsc --noEmit' },
        devDependencies: { '@playwright/test': '^1.66.0', '@types/node': '^24.0.0', typescript: '^5.9.0' },
      },
      null,
      2,
    )}\n`,
    'tsconfig.json': `${JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2023',
          module: 'ESNext',
          moduleResolution: 'Bundler',
          lib: ['ES2023', 'DOM'],
          types: ['node'],
          strict: true,
          noEmit: true,
          resolveJsonModule: true,
          skipLibCheck: true,
        },
        include: ['**/*.ts'],
        exclude: ['node_modules'],
      },
      null,
      2,
    )}\n`,
    '.gitignore': 'node_modules/\n.env\n.auth/\ntest-results/\nplaywright-report/\nblob-report/\n*.novo\n',
    '.gitattributes': '* text=auto eol=lf\n*.png binary\n',
    'README.md': `# ${oneLine(name)}

Testes automatizados com Playwright, criados no SentinelQA.

## Executar

\`\`\`
npm install
npx playwright install chromium
npx playwright test
\`\`\`

Copie \`.env.example\` para \`.env\` e preencha as senhas antes da primeira execução. O \`.env\` e a sessão em \`.auth/\` não vão para o repositório.

## Pastas

- \`tests/\`: os roteiros, por funcionalidade.
- \`flows/\`: passos que vários testes repetem, como entrar no sistema.
- \`pages/\`: os elementos de cada tela.
- \`data/\`: ambientes, dados e tabelas de exemplos, sem senhas.
- \`features/\`: cada teste em Gherkin, para ler e revisar.
- \`core/\`: base comum.
- \`.sentinelqa/\`: o que se monta no SentinelQA. O código acima é gerado a partir daqui.

Um arquivo gerado tem uma assinatura na primeira linha. Se você mudar o código, o SentinelQA percebe e pergunta antes de gerar de novo.
`,
    ...(workflow
      ? {
          '.github/workflows/testes.yml': `name: Testes
on:
  workflow_dispatch:
  pull_request:
jobs:
  testes:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: npm install
      - run: npx playwright install --with-deps chromium
      - run: npx playwright test
        # As senhas entram aqui, a partir dos segredos do repositório.
        env:
          CI: true
      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: relatorio
          path: playwright-report/
`,
        }
      : {}),
  }
}
