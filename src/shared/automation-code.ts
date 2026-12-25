import { fileStart } from './test-file'
import { openMethods } from './methods'
import { parseLocator, type Locator } from './locators'
import type { ProjectContent, ProjectMethod, ProjectTest } from './project'
import { envExample, place } from './project-code'
import { startsClean } from './session'
import { identifiers, isAppStep, isCheck, savedNames, type LeafStep, type Step } from './steps'
import { AUTOMATION_LABEL, type AutomationTarget } from './automation'

// Código dos testes em outras linguagens. O roteiro chama funções com o nome das ações; o que elas fazem está na pasta de apoio.

/** Arquivos de apoio de cada linguagem, iguais em toda exportação. */
export interface Support {
  /** Leitura da página, como expressão de JavaScript. */
  page: string
  dadosPy: string
  dadosRb: string
  seleniumPy: string
  playwrightPy: string
  robotPy: string
  paginaRb: string
  cypressJs: string
}

export interface AutomationFiles {
  files: Map<string, string>
  exported: number
  /** Testes que saíram marcados para pular, com o motivo. */
  skipped: { name: string; reason: string }[]
  /** Testes que não têm como existir fora do aplicativo. */
  left: string[]
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').replaceAll('"""', "'''").trim()
const slug = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60).replace(/_$/, '')

/** Um nome por texto, sem repetir. */
function unique(texts: string[], make: (text: string) => string): string[] {
  const taken = new Set<string>()
  return texts.map((text) => {
    const base = make(text)
    let name = base
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base}_${n}`
    taken.add(name.toLowerCase())
    return name
  })
}

const RESERVED =
  /^(?:and|as|assert|async|await|begin|break|class|continue|def|del|do|elif|else|elsif|end|ensure|except|expect|false|finally|for|from|global|if|import|in|is|lambda|module|next|nil|none|nonlocal|not|or|pagina|page|pass|raise|redo|rescue|retry|return|self|super|then|true|try|undef|unless|until|when|while|with|yield|dado|dados|exemplo|api|endereco|papel|rotulo|texto|dentro|em_json|completar|pytest|linhas|guardado)$/

type Names = Map<string, string>
const snakeNames = (texts: string[]): Names => {
  const names = unique(texts, (text) => {
    const name = slug(text)
    return !name || /^\d/.test(name) || RESERVED.test(name) ? `_${name}` : name
  })
  return new Map(texts.map((text, index) => [text, names[index]!]))
}

/** De onde vem o valor de um nome escrito como <nome>. */
type Source = { from: 'dado' | 'guardado' | 'exemplo' | 'param'; name: string }
type Lookup = (name: string) => Source | null

interface Call {
  name: string
  args: string[]
  named?: [string, string][]
}

/** Como cada linguagem escreve um texto e uma chamada. */
interface Dialect {
  quote(text: string): string
  join(parts: string[]): string
  read(source: Source, json: boolean): string
  map(entries: [string, string][]): string
  call(call: Call): string
  names(texts: string[]): Names
  comment: string
}

const js = (text: string) => JSON.stringify(text)
/** Aspas duplas do Python e do JSON aceitam as mesmas sequências, fora de um caractere sem par. */
const python: Dialect = {
  quote: js,
  join: (parts) => parts.join(' + '),
  read: ({ from, name }, json) => {
    const code = from === 'dado' || from === 'guardado' ? `${from}(${js(name)})` : from === 'exemplo' ? `exemplo[${js(name)}]` : name
    return json ? `em_json(${code})` : code
  },
  map: (entries) => `{${entries.map(([key, value]) => `${js(key)}: ${value}`).join(', ')}}`,
  call: ({ name, args, named = [] }) => `pagina.${name}(${[...args, ...named.map(([key, value]) => `${key}=${value}`)].join(', ')})`,
  names: snakeNames,
  comment: '#',
}

/** Aspas simples quando dá, porque nas duplas o Ruby lê #{}. */
const rubyText = (text: string) => (/^[^'\\\n\r\t]*$/.test(text) ? `'${text}'` : js(text).replace(/#(?=[{$@])/g, '\\#'))
const ruby: Dialect = {
  quote: rubyText,
  join: (parts) => parts.join(' + '),
  read: ({ from, name }, json) => {
    const code = from === 'dado' || from === 'guardado' ? `Dados.${from}(${rubyText(name)})` : from === 'exemplo' ? `exemplo[${rubyText(name)}]` : name
    return json ? `Dados.em_json(${code})` : code
  },
  map: (entries) => (entries.length ? `{ ${entries.map(([key, value]) => `${rubyText(key)} => ${value}`).join(', ')} }` : '{}'),
  call: ({ name, args, named = [] }) => {
    const all = [...args, ...named.map(([key, value]) => `${key}: ${value}`)].join(', ')
    return `pagina.${name}${all && `(${all})`}`
  },
  names: snakeNames,
  comment: '#',
}

const camel = (name: string) => name.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase())
const CYPRESS_TAKEN = /^(?:cy|it|describe|context|before|beforeEach|after|afterEach|expect|assert|fluxos|exemplos|abrir|voltar|recarregar|clicar|enviarArquivo|verTempo|duploClique|passarMouse|arrastar|soltar|preencher|selecionar|tecla|tamanho|verTexto|naoVerTexto|verElemento|verValor|verEstado|verEndereco|requisicao|esperarEntrada|simular|pararSimulacao|emJson|valorGuardado|carregarDados|limparSimulacoes|script)$/
const cypress: Dialect = {
  quote: js,
  join: (parts) => parts.join(' + '),
  read: ({ from, name }, json) => {
    const code = from === 'guardado' ? `valorGuardado(${js(name)})` : from === 'dado' ? `dado(${js(name)})` : from === 'exemplo' ? `exemplo[${js(name)}]` : name
    return json ? `emJson(${code})` : code
  },
  map: (entries) => `{ ${entries.map(([key, value]) => `${js(key)}: ${value}`).join(', ')} }`,
  call: ({ name, args, named = [] }) =>
    `${camel(name)}(${[...args, ...(named.length ? [`{ ${named.map(([key, value]) => `${key}: ${value}`).join(', ')} }`] : [])].join(', ')})`,
  names: (texts) => new Map([...identifiers(texts)].map(([text, name]) => [text, CYPRESS_TAKEN.test(name) || RESERVED.test(name) ? `_${name}` : name])),
  comment: '//',
}

/** No Robot, tudo é texto: os dados entram como <nome> e a palavra-chave os lê. */
const robotText = (text: string) =>
  (text
    .replace(/\\/g, '\\\\')
    .replace(/([$@&%])(?=\{)/g, '\\$1')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t')
    .replace(/ (?= )/g, ' \\')
    .replace(/^ | $/g, '${SPACE}')
    .replace(/^#/, '\\#')
    // Um texto como valor=10 seria lido como o nome de um parâmetro.
    .replace(/^(\w+)=/, (all, name: string) => (/^(?:largura|altura|caminho|alvo|valor|opcao|nome|conteudo|estado|trecho|metodo|status|reason)$/.test(name) ? `${name}\\=` : all)))
const robotName = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const KEYWORDS: Record<string, string> = { nao_ver_texto: 'Nao Ver Texto', tamanho: 'Tamanho Da Tela' }
const title = (name: string) => KEYWORDS[name] ?? name.split('_').map((word) => word[0]!.toUpperCase() + word.slice(1)).join(' ')
const robot: Dialect = {
  quote: robotText,
  join: (parts) => parts.join(''),
  // Em um corpo JSON, a palavra-chave troca o nome pelo valor já escapado.
  read: ({ from, name }, json) => (from === 'dado' || from === 'guardado' ? `<${name}>` : json ? `<${robotName(name)}>` : `\${${robotName(name)}}`),
  map: () => '',
  call: ({ name, args }) => [title(name), ...args.map((arg) => arg || '${EMPTY}')].join('    '),
  names: (texts) => {
    const names = unique(texts, robotName)
    return new Map(texts.map((text, index) => [text, names[index]!]))
  },
  comment: '#',
}

const DIALECT: Record<AutomationTarget, Dialect> = {
  'playwright-python': python,
  'selenium-python': python,
  'selenium-ruby': ruby,
  cypress,
  robot,
}

/** Passo que a ferramenta escolhida não tem como fazer. */
function unsupported(step: Step, target: AutomationTarget): string | null {
  if (step.action === 'ver-tela') return 'compara a tela com a imagem aprovada'
  if (step.action === 'ver-acessibilidade') return 'verifica acessibilidade'
  if (step.action === 'ver-seguranca') return 'verifica segurança'
  if (step.action === 'ver-evento') return 'confere evento do Google Analytics'
  if (/simula/.test(step.action) && target !== 'playwright-python' && target !== 'cypress') return 'simula uma resposta de API'
  return null
}

class Writer {
  readonly d: Dialect
  private flows: Names
  private known: Set<string>
  /** Nomes que algum passo guarda de uma resposta. */
  private kept: Set<string>
  constructor(
    readonly content: ProjectContent,
    readonly target: AutomationTarget,
  ) {
    this.d = DIALECT[target]
    this.flows = this.d.names(content.methods.map(({ name }) => name))
    this.kept = new Set(savedNames([...content.tests, ...content.methods]))
    this.known = new Set([...content.data, ...content.environments.flatMap(({ data }) => data ?? [])].map(({ name }) => name))
  }

  text(value: string, local: Lookup, json = false): string {
    const { quote, join, read } = this.d
    const parts = value.split(/<([^<>]+)>/).reduce<{ code: string | null; text: string }[]>((all, part, index) => {
      const source = index % 2 ? (local(part) ?? (this.known.has(part) ? ({ from: 'dado', name: part } as const) : this.kept.has(part) ? ({ from: 'guardado', name: part } as const) : null)) : null
      if (source) return [...all, { code: read(source, json), text: '' }]
      const literal = index % 2 ? `<${part}>` : part
      const last = all.at(-1)
      return last?.code === null ? [...all.slice(0, -1), { code: null, text: last.text + literal }] : [...all, { code: null, text: literal }]
    }, [])
    const useful = parts.filter(({ code, text }) => code !== null || text)
    // O texto inteiro é escapado de uma vez no Robot, para um espaço entre duas partes não sumir.
    return useful.length ? join(useful.map(({ code, text }) => code ?? quote(text))) : quote('')
  }

  private url(value: string, local: Lookup): string {
    const { from, path } = place(value, this.content.environments)
    const code = this.text(path, local)
    if (this.target === 'robot') return from === 'api' ? `api:${code}` : code
    if (from === null && /^[a-z][a-z\d+.-]*:|^</i.test(path)) return code
    const name = from === 'api' ? 'api' : 'endereco'
    return this.target === 'selenium-ruby' ? `Dados.${name}(${code})` : `${name}(${code})`
  }

  private locator(selector: string, local: Lookup): string {
    const text = (value: string) => this.text(value, local)
    if (this.target === 'robot') return text(selector)
    const helper = (name: string) => (this.target === 'selenium-ruby' ? `Achar.${name}` : name)
    const code = (item: Locator, raw: string): string => {
      switch (item.by) {
        case 'papel':
          return `${helper('papel')}(${text(item.role)}, ${text(item.name)})`
        case 'rotulo':
          return `${helper('rotulo')}(${text(item.text)})`
        case 'texto':
          return `${helper('texto')}(${text(item.text)}${item.tag && `, ${text(item.tag)}`})`
        case 'dentro': {
          const at = raw.indexOf(' >> ')
          return `${helper('dentro')}(${code(item.scope, raw.slice('dentro='.length, at))}, ${code(item.inner, raw.slice(at + 4))})`
        }
        default:
          return text(raw)
      }
    }
    return code(parseLocator(selector), selector)
  }

  /** O mesmo elemento com os localizadores do próprio Playwright. */
  private native(selector: string, local: Lookup): string {
    const text = (value: string) => this.text(value, local)
    const code = (item: Locator, base: string): string => {
      switch (item.by) {
        case 'papel':
          return `${base}.get_by_role(${text(item.role)}, name=${text(item.name)}, exact=True)`
        case 'rotulo':
          return `${base}.get_by_label(${text(item.text)}, exact=True)`
        case 'texto':
          return item.tag ? `${base}.locator(${text(item.tag)}).filter(has_text=${text(item.text)}).first` : `${base}.get_by_text(${text(item.text)}, exact=True)`
        case 'teste':
          return `${base}.get_by_test_id(${text(item.id)})`
        case 'dentro':
          return code(item.inner, code(item.scope, base))
        case 'css':
          return `${base}.locator(${text(item.css)})`
        case 'app':
          throw new Error('Um elemento de aplicativo não existe em uma página.')
      }
    }
    return code(parseLocator(selector), 'page')
  }

  private request(step: Extract<Step, { action: 'requisicao' }>, local: Lookup): string {
    const text = (value: string, json = false) => this.text(value, local, json)
    const headers = Object.entries(step.headers ?? {})
    const fields = step.fields ?? []
    const save = step.save ?? []
    const [method, url, status] = [this.d.quote(step.method), this.url(step.url, local), String(step.status)]
    if (this.target === 'robot') {
      const pairs = [
        ...headers.map(([name, value]) => [`cabecalho:${robotText(name)}`, text(value)]),
        ...(step.body ? [['corpo', text(step.body, true)]] : []),
        ...[...new Set([...(step.body ?? '').matchAll(/<([^<>]+)>/g)].map(([, name]) => name!))].flatMap((name) => {
          const source = local(name)
          return source ? [[`valor:${robotName(source.name)}`, this.d.read(source, false)]] : []
        }),
        ...(step.contains ? [['contem', text(step.contains)]] : []),
        ...fields.map(({ path, value }) => [`campo:${robotText(path)}`, text(value)]),
        ...save.map(({ name, path }) => [`guardar:${robotText(name)}`, robotText(path)]),
      ]
      return this.d.call({ name: 'requisicao', args: [method, url, status, ...pairs.flat()] })
    }
    const named: [string, string][] = [
      ['status', status],
      ...(headers.length ? [['cabecalhos', this.d.map(headers.map(([name, value]) => [name, text(value)]))] as [string, string]] : []),
      ...(step.body ? [['corpo', text(step.body, true)] as [string, string]] : []),
      ...(step.contains ? [['contem', text(step.contains)] as [string, string]] : []),
      ...(fields.length ? [['campos', this.d.map(fields.map(({ path, value }) => [path, text(value)]))] as [string, string]] : []),
      ...(save.length ? [['guardar', this.d.map(save.map(({ name, path }) => [name, this.d.quote(path)]))] as [string, string]] : []),
    ]
    return this.d.call({ name: 'requisicao', args: [method, url], named })
  }

  line(step: Step, local: Lookup): string {
    const code = this.write(step, local)
    // O Cypress monta a lista de comandos antes de rodar: o valor guardado só existe na hora.
    return this.target === 'cypress' && code.includes('valorGuardado(') ? `cy.then(() => { ${code} })` : code
  }

  private write(step: Step, local: Lookup): string {
    const reason = unsupported(step, this.target)
    if (reason) return `${this.d.comment} Este passo ${reason} e só existe no SentinelQA e no Playwright com TypeScript.`
    const text = (value: string) => this.text(value, local)
    const { call } = this.d
    if (step.action === 'usar') return this.flow(step, local)
    if (step.action === 'requisicao') return this.request(step, local)
    if (step.action === 'simular') {
      return call({
        name: 'simular',
        args: [this.d.quote(step.effect), text(place(step.url, this.content.environments).path)],
        named: [
          ...(step.method ? [['metodo', this.d.quote(step.method)] as [string, string]] : []),
          ...(step.effect === 'resposta' ? [['status', String(step.status)] as [string, string]] : []),
          ...(step.effect === 'resposta' && step.body ? [['corpo', this.text(step.body, local, true)] as [string, string]] : []),
          ...(step.effect === 'lenta' ? [['segundos', String(step.seconds ?? 0)] as [string, string]] : []),
        ],
      })
    }
    if (step.action === 'parar-simulacao') return call({ name: 'parar_simulacao', args: [] })
    if (this.target === 'playwright-python') {
      const code = this.nativeLine(step, local)
      if (code) return code
    }
    // O Playwright recebe o elemento; as outras, a forma de achar.
    const at = () => {
      const [selector] = 'target' in step ? step.target.selectors : []
      if (!selector) throw new Error('Um passo ficou sem o elemento.')
      return this.target === 'playwright-python' ? this.native(selector, local) : this.locator(selector, local)
    }
    const simple = (name: string, ...args: string[]) => call({ name, args })
    switch (step.action) {
      case 'abrir':
        return simple('abrir', this.url(step.url, local))
      case 'voltar':
      case 'recarregar':
        return simple(step.action)
      case 'clicar':
      case 'duplo-clique':
      case 'passar-mouse':
      case 'arrastar':
      case 'soltar':
      case 'ver-elemento':
        return simple(step.action.replace('-', '_'), at())
      case 'preencher':
      case 'selecionar':
      case 'ver-valor':
        return simple(step.action.replace('-', '_'), at(), text(step.value))
      case 'enviar-arquivo': {
        const start = fileStart(step)
        const named: [string, string][] = [
          ...(step.size ? [['kb', String(step.size)] as [string, string]] : []),
          'text' in start ? ['texto', text(start.text)] : ['base64', this.d.quote(start.base64)],
        ]
        // No Robot, os valores com nome são pares.
        return this.target === 'robot' ? simple('enviar_arquivo', at(), text(step.name), ...named.flat()) : call({ name: 'enviar_arquivo', args: [at(), text(step.name)], named })
      }
      case 'tecla':
        return simple('tecla', this.d.quote(step.value))
      case 'ver-texto':
        return simple('ver_texto', text(step.value))
      case 'nao-ver-texto':
        return simple('nao_ver_texto', text(step.value))
      case 'ver-estado':
        return this.target === 'playwright-python' ? simple('ver_recusado', at()) : simple('ver_estado', at(), this.d.quote(step.state))
      case 'ver-tempo':
        return simple('ver_tempo', this.d.quote(step.metric), this.target === 'robot' ? text(String(step.limit)) : String(step.limit))
      case 'ver-url':
        return simple('ver_endereco', text(place(step.value, this.content.environments).path))
      default:
        throw new Error('Um passo de aplicativo não existe em uma página.')
    }
  }

  private nativeLine(step: LeafStep, local: Lookup): string | null {
    const text = (value: string) => this.text(value, local)
    const at = () => this.native('target' in step ? step.target.selectors[0]! : '', local)
    switch (step.action) {
      case 'abrir':
        return `page.goto(${this.url(step.url, local)})`
      case 'voltar':
        return 'page.go_back()'
      case 'recarregar':
        return 'page.reload()'
      case 'clicar':
        return `${at()}.click()`
      case 'duplo-clique':
        return `${at()}.dblclick()`
      case 'passar-mouse':
        return `${at()}.hover()`
      case 'preencher':
        return `${at()}.fill(${text(step.value)})`
      case 'selecionar':
        return `${at()}.select_option(${text(step.value)})`
      case 'tecla':
        return `page.keyboard.press(${js(step.value)})`
      case 'ver-elemento':
        return `expect(${at()}).to_be_visible()`
      case 'ver-estado':
        return step.state === 'recusado' ? null : `expect(${at()}).to_be_${step.state === 'habilitado' ? 'enabled' : 'disabled'}()`
      default:
        return null
    }
  }

  private flow(step: { method: string; values: Record<string, string> }, local: Lookup): string {
    const method = this.content.methods.find(({ name }) => name === step.method)
    if (!method) throw new Error(`O fluxo ${step.method} não existe mais.`)
    const name = this.flows.get(method.name)!
    const ids = this.d.names(method.params)
    const values = method.params.map((param) => [ids.get(param)!, this.text(step.values[param] ?? '', local)] as const)
    switch (this.target) {
      case 'robot':
        return [`Fluxo ${name}`, ...values.map(([, value]) => value || '${EMPTY}')].join('    ')
      case 'cypress':
        return `fluxos.${name}(${values.length ? `{ ${values.map(([key, value]) => `${key}: ${value}`).join(', ')} }` : ''})`
      case 'selenium-ruby':
        return `Fluxos.${name}(${['pagina', ...values.map(([key, value]) => `${key}: ${value}`)].join(', ')})`
      default:
        return `fluxos.${name}(${['page', 'pagina'].slice(this.target === 'playwright-python' ? 0 : 1).concat(values.map(([key, value]) => `${key}=${value}`)).join(', ')})`
    }
  }

  flowsFile(): string | null {
    const { methods } = this.content
    if (!methods.length) return null
    const blocks = methods.map((method) => this.flowBlock(method))
    switch (this.target) {
      case 'robot':
        return ['*** Settings ***', 'Library    ../apoio/SentinelQA.py', '', '*** Keywords ***', blocks.join('\n\n'), ''].join('\n')
      case 'selenium-ruby':
        return ['# frozen_string_literal: true', '', '# Passos que se repetem em vários testes.', "require_relative '../apoio/pagina'", '', 'module Fluxos', '  module_function', '', blocks.map((block) => block.replace(/^(?=.)/gm, '  ')).join('\n\n'), 'end', ''].join('\n')
      case 'cypress': {
        const body = blocks.join('\n\n')
        return ['// Passos que se repetem em vários testes.', ...this.imports(body, './pagina'), '', body.replaceAll('fluxos.', ''), ''].join('\n')
      }
      default: {
        const body = blocks.join('\n\n\n')
        return ['"""Passos que se repetem em vários testes."""', ...this.imports(body, ''), '', '', body.replaceAll(/^( {4})fluxos\./gm, '$1'), ''].join('\n')
      }
    }
  }

  private flowBlock(method: ProjectMethod): string {
    const ids = this.d.names(method.params)
    const local: Lookup = (name) => (ids.has(name) ? { from: 'param', name: ids.get(name)! } : null)
    const name = this.flows.get(method.name)!
    const list = [...ids.values()]
    const lines = method.steps.map((step) => this.line(step, local)).map((line) => `    ${line}`)
    const about = oneLine(method.name)
    switch (this.target) {
      case 'robot':
        return [`Fluxo ${name}`, ...(list.length ? [`    [Arguments]    ${list.map((id) => `\${${id}}`).join('    ')}`] : []), ...this.robotBody(lines)].join('\n')
      case 'selenium-ruby':
        return [`# ${about}`, `def ${name}(${['pagina', ...list.map((id) => `${id}:`)].join(', ')})`, ...lines.map((line) => line.slice(2)), 'end'].join('\n')
      case 'cypress':
        return [`/** ${about.replaceAll('*/', '* /')} */`, `export function ${name}(${list.length ? `{ ${list.join(', ')} }` : ''}) {`, ...lines.map((line) => line.slice(2)), '}'].join('\n')
      default: {
        const args = [...(this.target === 'playwright-python' ? ['page: Page', 'pagina: Pagina'] : ['pagina: Pagina']), ...list.map((id) => `${id}: str`)]
        return [`def ${name}(${args.join(', ')}) -> None:`, `    """${about.replace(/["\\]/g, "'")}"""`, ...lines].join('\n')
      }
    }
  }

  /** Um bloco só com comentários não existe no Robot. */
  private robotBody(lines: string[]): string[] {
    return lines.some((line) => !/^\s*#/.test(line)) ? lines : [...lines, '    No Operation']
  }

  /** Só o que o código usa. */
  private imports(code: string, from: string): string[] {
    const plain = code.replace(/"(?:[^"\\]|\\.)*"/g, '""')
    const uses = (name: string) => new RegExp(`(?<![\\w.])${name}\\(`).test(plain)
    if (this.target === 'cypress') {
      const all = ['abrir', 'api', 'arrastar', 'clicar', 'completar', 'dado', 'dentro', 'duploClique', 'emJson', 'endereco', 'enviarArquivo', 'esperarEntrada', 'naoVerTexto', 'papel', 'pararSimulacao', 'passarMouse', 'preencher', 'recarregar', 'requisicao', 'rotulo', 'selecionar', 'simular', 'soltar', 'tamanho', 'tecla', 'texto', 'valorGuardado', 'verElemento', 'verEndereco', 'verTempo', 'verEstado', 'verTexto', 'verValor', 'voltar'].filter(uses)
      return [...(all.length ? [`import { ${all.join(', ')} } from '${from}'`] : []), ...(plain.includes('fluxos.') && from !== './pagina' ? ["import * as fluxos from '../support/fluxos'"] : [])]
    }
    const native = this.target === 'playwright-python'
    const data = ['api', 'completar', 'dado', 'em_json', 'endereco', 'guardado'].filter(uses)
    const page = [...(plain.includes('Pagina') ? ['Pagina'] : []), ...(native ? [] : ['dentro', 'papel', 'rotulo', 'texto'].filter(uses))]
    return [
      ...(/@pytest\./.test(code) ? ['import pytest'] : []),
      ...(native ? [`from playwright.sync_api import Page${uses('expect') ? ', expect' : ''}`] : []),
      '',
      ...(/^ +fluxos\./m.test(plain) && from ? ['import fluxos'] : []),
      ...(data.length ? [`from apoio.dados import ${data.join(', ')}`] : []),
      ...(page.length ? [`from apoio.pagina import ${page.join(', ')}`] : []),
    ].filter((line, index, all) => line || (index > 0 && index < all.length - 1))
  }

  /** Código de um teste e, quando ele não roda nesta ferramenta, o motivo. */
  test(test: ProjectTest): { code: string; reason: string | null } {
    const { content, target } = this
    const columns = test.examples?.columns ?? []
    const local: Lookup = (name) => (columns.includes(name) ? { from: 'exemplo', name } : null)
    const inner = openMethods({ ...test, id: 0, lastRun: null }, content.methods).steps
    const reasons = [...new Set(inner.flatMap((step) => unsupported(step, target) ?? []))]
    const reason = reasons.length ? `O teste ${reasons.join(' e ')}, o que não existe nesta ferramenta.` : null
    const login = content.login && !startsClean(test.session ?? '', inner) ? [{ action: 'usar', method: content.login.method, values: content.login.values } as const] : []
    const { viewport } = test
    const size = viewport
      ? [target === 'playwright-python' ? `page.set_viewport_size({"width": ${viewport.width}, "height": ${viewport.height}})` : this.d.call({ name: 'tamanho', args: [String(viewport.width), String(viewport.height)] })]
      : []
    const last = content.methods.find(({ name }) => name === content.login?.method)?.steps.at(-1)
    const lines = [
      ...size,
      ...login.map((step) => this.line(step, local)),
      ...(login.length && last && !isCheck(last) ? [this.d.call({ name: 'esperar_entrada', args: [] })] : []),
      ...test.steps.map((step) => this.line(step, local)),
    ]
    const name = oneLine(test.name)
    const tags = (test.tags ?? []).map(slug).filter(Boolean)
    const rows = (test.examples?.rows ?? []).map((row) => columns.map((column, index) => [column, this.d.quote(row[index] ?? '')] as [string, string]))
    return { code: this.shape({ test, name, tags, reason, lines, rows, columns }), reason }
  }

  private shape({ test, name, tags, reason, lines, rows, columns }: { test: ProjectTest; name: string; tags: string[]; reason: string | null; lines: string[]; rows: [string, string][][]; columns: string[] }): string {
    const { quote, map } = this.d
    const table = test.examples !== undefined && test.examples !== null
    const feature = oneLine(test.feature) || 'Testes'
    switch (this.target) {
      case 'robot': {
        const args = columns.map((column) => `\${${robotName(column)}}`)
        const skip = reason ? [`    Skip    ${robotText(reason)}`] : []
        const label = robotName(name) || 'Teste'
        const settings = [
          '*** Settings ***',
          `Documentation    ${robotText(feature)}`,
          'Library    SeleniumLibrary    run_on_failure=Capture Page Screenshot',
          'Library    ../apoio/SentinelQA.py',
          ...(this.content.methods.length ? ['Resource    ../recursos/fluxos.resource'] : []),
          'Test Setup    Abrir Navegador',
          'Test Teardown    Close All Browsers',
          ...(tags.length ? [`Test Tags    ${tags.join('    ')}`] : []),
        ]
        const body = this.robotBody(lines.map((line) => `    ${line}`))
        if (!table) return [...settings, '', '*** Test Cases ***', label, ...skip, ...body, ''].join('\n')
        return [
          ...settings, '', '*** Test Cases ***',
          ...rows.flatMap((row, index) => [`${label} exemplo ${index + 1}`, ...skip, `    Executar o exemplo    ${row.map(([, value]) => value || '${EMPTY}').join('    ')}`, '']),
          '*** Keywords ***', 'Executar o exemplo', `    [Arguments]    ${args.join('    ')}`, ...body, '',
        ].join('\n')
      }
      case 'selenium-ruby': {
        const pad = table ? '    ' : '  '
        const meta = tags.map((tag) => `, ${tag}: true`).join('')
        const block = [
          `it ${table ? `"${js(name).slice(1, -1).replace(/#(?=[{$@])/g, '\\#')}, exemplo #{indice}"` : quote(name)}${meta} do`,
          ...(reason ? [`  skip ${quote(reason)}`] : []),
          ...(table ? ['  exemplo = linha.transform_values { |valor| Dados.completar(valor) }'] : []),
          ...lines.map((line) => `  ${line}`),
          'end',
        ]
        return [
          '# frozen_string_literal: true', '', "require 'spec_helper'", '',
          `RSpec.describe ${quote(feature)} do`,
          ...(table ? ['  [', ...rows.map((row) => `    ${map(row)},`), '  ].each.with_index(1) do |linha, indice|'] : []),
          ...block.map((line) => pad + line),
          ...(table ? ['  end'] : []),
          'end', '',
        ].join('\n')
      }
      case 'cypress': {
        const run = reason ? 'it.skip' : 'it'
        const options = tags.length ? `{ tags: [${tags.map((tag) => js(`@${tag}`)).join(', ')}] }, ` : ''
        const block = [
          ...(reason ? [`// ${reason}`] : []),
          `${run}(${table ? `${js(`${name}, exemplo `)} + (indice + 1)` : js(name)}, ${options}() => {`,
          ...(table ? ['  const exemplo = Object.fromEntries(Object.entries(linha).map(([nome, valor]) => [nome, completar(valor)]))'] : []),
          ...lines.map((line) => `  ${line}`),
          '})',
        ]
        const body = [
          ...(table ? ['const linhas = [', ...rows.map((row) => `  ${map(row)},`), ']', ''] : []),
          `describe(${js(feature)}, () => {`,
          ...(table ? ['  linhas.forEach((linha, indice) => {'] : []),
          ...block.map((line) => `${table ? '    ' : '  '}${line}`),
          ...(table ? ['  })'] : []),
          '})', '',
        ].join('\n')
        return [...this.imports(body, '../support/pagina'), '', body].join('\n')
      }
      default: {
        const native = this.target === 'playwright-python'
        const args = [...(native ? ['page: Page'] : []), 'pagina: Pagina', ...(table ? ['exemplo: dict'] : [])]
        const body = [
          ...(table ? ['LINHAS = [', ...rows.map((row) => `    ${map(row)},`), ']', '', ''] : []),
          ...tags.map((tag) => `@pytest.mark.${tag}`),
          ...(reason ? [`@pytest.mark.skip(reason=${js(reason)})`] : []),
          ...(table ? ['@pytest.mark.parametrize("exemplo", LINHAS, ids=lambda linha: str(LINHAS.index(linha) + 1))'] : []),
          `def test_${slug(name) || 'teste'}(${args.join(', ')}) -> None:`,
          `    """${`${feature}: ${name}`.replace(/["\\]/g, "'")}"""`,
          ...(table ? ['    exemplo = {nome: completar(valor) for nome, valor in exemplo.items()}'] : []),
          ...lines.map((line) => `    ${line}`),
          '',
        ].join('\n')
        return [...this.imports(body, 'testes'), '', '', body].join('\n')
      }
    }
  }
}

/** Só os dados que os testes escolhidos citam: os outros não saem do aplicativo. */
function onlyUsed(content: ProjectContent): ProjectContent {
  const text = JSON.stringify([content.tests, content.methods, content.login])
  const used = <T extends { name: string }>(list: T[]) => list.filter(({ name }) => text.includes(JSON.stringify(`<${name}>`).slice(1, -1)))
  return { ...content, data: used(content.data), environments: content.environments.map((item) => ({ ...item, data: used(item.data ?? []) })) }
}

const START: Record<AutomationTarget, { need: string; install: string[]; run: string; show: string }> = {
  'playwright-python': { need: 'Python 3.10 ou mais novo', install: ['python -m venv .venv', '.venv/bin/pip install -r requirements.txt   # no Windows: .venv\\Scripts\\pip', '.venv/bin/playwright install chromium'], run: '.venv/bin/pytest', show: '.venv/bin/pytest --headed' },
  'selenium-python': { need: 'Python 3.10 ou mais novo e o Google Chrome', install: ['python -m venv .venv', '.venv/bin/pip install -r requirements.txt   # no Windows: .venv\\Scripts\\pip'], run: '.venv/bin/pytest', show: 'QA_MOSTRAR=1 no arquivo .env' },
  'selenium-ruby': { need: 'Ruby 3.1 ou mais novo e o Google Chrome', install: ['bundle install'], run: 'bundle exec rspec', show: 'QA_MOSTRAR=1 no arquivo .env' },
  cypress: { need: 'Node.js 22 ou mais novo', install: ['npm install'], run: 'npm test', show: 'npm run abrir' },
  robot: { need: 'Python 3.10 ou mais novo e o Google Chrome', install: ['python -m venv .venv', '.venv/bin/pip install -r requirements.txt   # no Windows: .venv\\Scripts\\pip'], run: '.venv/bin/robot --outputdir resultados testes', show: 'QA_MOSTRAR=1 no arquivo .env' },
}

function readme(content: ProjectContent, target: AutomationTarget, skipped: AutomationFiles['skipped']): string {
  const { need, install, run, show } = START[target]
  return [
    `# ${oneLine(content.name)}: ${AUTOMATION_LABEL[target]}`, '',
    'Testes exportados do SentinelQA. Este código é uma cópia: o que mudar aqui não volta para o aplicativo.', '',
    '## Preparar', '', `Precisa de ${need}.`, '', '```', ...install, '```', '',
    'Copie `.env.example` para `.env` e preencha as senhas. Elas não saem do aplicativo na exportação.', '',
    '## Rodar', '', '```', run, '```', '',
    `Para ver o navegador: \`${show}\`.`, '',
    '- `QA_AMBIENTE` escolhe um ambiente de `dados/ambientes.json`. Vazio usa o primeiro.',
    '- `QA_ESPERA` é quanto uma ação espera, em segundos. O padrão é 10.', '',
    ...(target === 'cypress' ? ['O Cypress roda cada teste em um site só. Um teste que passa de um domínio para outro precisa de `cy.origin`.', ''] : []),
    ...(target !== 'playwright-python' ? ['"Não ver texto" espera a página carregar e a rede ficar parada por meio segundo. Uma resposta mais lenta que isso pode mudar a tela depois da conferência.', ''] : []),
    ...(skipped.length ? ['## Testes que são pulados', '', ...skipped.map(({ name, reason }) => `- **${oneLine(name)}:** ${reason}`), ''] : []),
  ].join('\n')
}

const CONFTEST_SELENIUM = `import pytest

from apoio.pagina import Pagina, abrir_navegador


@pytest.fixture
def pagina():
    navegador = abrir_navegador()
    yield Pagina(navegador)
    navegador.quit()
`
const CONFTEST_PLAYWRIGHT = `import pytest
from playwright.sync_api import Page, expect

from apoio.dados import ESPERA
from apoio.pagina import Pagina

expect.set_options(timeout=ESPERA * 1000)


@pytest.fixture
def pagina(page: Page) -> Pagina:
    page.set_default_timeout(ESPERA * 1000)
    return Pagina(page)
`
const SPEC_HELPER = `# frozen_string_literal: true

require 'apoio/pagina'
require 'recursos/fluxos' if File.exist?(File.join(Dados::RAIZ, 'recursos', 'fluxos.rb'))

RSpec.shared_context 'com o navegador' do
  let(:pagina) { @pagina }

  around do |exemplo|
    navegador = Pagina.abrir_navegador
    @pagina = Pagina.new(navegador)
    exemplo.run
  ensure
    navegador&.quit
  end
end

RSpec.configure { |config| config.include_context 'com o navegador' }
`
const CYPRESS_CONFIG = `import { readFileSync, existsSync } from 'node:fs'
import { defineConfig } from 'cypress'

if (existsSync('.env')) process.loadEnvFile('.env')
const ler = (nome) => JSON.parse(readFileSync(new URL(\`./dados/\${nome}\`, import.meta.url), 'utf8'))
const ambientes = ler('ambientes.json')
const gerais = ler('dados.json')
const escolhido = process.env.QA_AMBIENTE
const ambiente = escolhido ? ambientes.find(({ nome }) => nome === escolhido) : ambientes[0]
if (escolhido && !ambiente) throw new Error(\`O ambiente \${escolhido} não está em dados/ambientes.json.\`)

const variavel = (nome) =>
  \`QA_\${nome.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '').toUpperCase()}\`
const nomes = [...new Set([...gerais, ...ambientes.flatMap(({ dados }) => dados)].map(({ nome }) => nome))]
const espera = Number(process.env.QA_ESPERA || 10)

export default defineConfig({
  allowCypressEnv: false,
  // Os valores do .env só chegam ao teste por cy.env, que não os deixa na página.
  env: Object.fromEntries(nomes.map((nome) => [nome, process.env[variavel(nome)] ?? ''])),
  expose: { espera, dados: { ambiente: ambiente ?? null, gerais, nomes } },
  defaultCommandTimeout: espera * 1000,
  viewportWidth: 1280,
  viewportHeight: 800,
  e2e: {
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: 'cypress/support/e2e.js',
  },
})
`

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

/** Uma pasta pronta para rodar, só com os testes recebidos. O conteúdo já vem com as senhas trocadas por nomes. */
export function automationFiles(all: ProjectContent, target: AutomationTarget, support: Support): AutomationFiles {
  const isApp = (steps: Step[]) => steps.some(isAppStep)
  const opened = (test: ProjectTest) => openMethods({ ...test, id: 0, lastRun: null }, all.methods).steps
  const tests = all.tests.filter((test) => !isApp(opened(test)))
  const left = all.tests.filter((test) => !tests.includes(test)).map(({ name }) => name)
  const called = new Set(tests.flatMap(({ steps }) => steps.flatMap((step) => (step.action === 'usar' ? [step.method] : []))))
  if (all.login && tests.length) called.add(all.login.method)
  // O elemento de uma tela pode ter mudado depois que o passo foi gravado.
  const elements = new Map(all.screens.flatMap((screen) => screen.elements.map((element) => [element.id, element] as const)))
  const current = <S extends Step>(step: S): S => {
    const selectors = 'target' in step ? elements.get(step.target.element ?? '')?.selectors : undefined
    return selectors?.length && 'target' in step ? { ...step, target: { ...step.target, selectors } } : step
  }
  const content = onlyUsed({
    ...all,
    tests: tests.map((test) => ({ ...test, steps: test.steps.map(current) })),
    methods: all.methods.filter(({ name, steps }) => called.has(name) && !isApp(steps)).map((method) => ({ ...method, steps: method.steps.map(current) })),
  })
  const writer = new Writer(content, target)
  const files = new Map<string, string>()
  const names = unique(content.tests.map(({ name }) => name), (name) => slug(name) || 'teste')
  const skipped: AutomationFiles['skipped'] = []
  const place = {
    'playwright-python': (name: string) => `testes/test_${name}.py`,
    'selenium-python': (name: string) => `testes/test_${name}.py`,
    'selenium-ruby': (name: string) => `spec/${name}_spec.rb`,
    cypress: (name: string) => `cypress/e2e/${name}.cy.js`,
    robot: (name: string) => `testes/${name}.robot`,
  }[target]
  content.tests.forEach((test, index) => {
    const { code, reason } = writer.test(test)
    files.set(place(names[index]!), code)
    if (reason) skipped.push({ name: test.name, reason })
  })

  const datum = (list: ProjectContent['data']) => list.map(({ name, value, secret }) => (secret ? { nome: name, segredo: true } : { nome: name, valor: value }))
  files.set('dados/dados.json', json(datum(content.data)))
  files.set('dados/ambientes.json', json(content.environments.map(({ name, site, api, data = [] }) => ({ nome: name, site, api, dados: datum(data) }))))
  files.set('.env.example', envExample(content))
  files.set('.gitignore', ['.env', '.venv/', '__pycache__/', '.pytest_cache/', 'node_modules/', 'test-results/', 'resultados/', 'cypress/screenshots/', 'cypress/videos/', ''].join('\n'))
  files.set('README.md', readme(content, target, skipped))

  const flows = writer.flowsFile()
  const markers = [...new Set(content.tests.flatMap(({ tags = [] }) => tags.map(slug).filter(Boolean)))]
  const pytest = ['[pytest]', 'pythonpath = .', 'testpaths = testes', ...(markers.length ? ['markers =', ...markers.map((tag) => `    ${tag}`)] : []), ''].join('\n')
  if (target === 'cypress') {
    if (flows) files.set('cypress/support/fluxos.js', flows)
    files.set('cypress/support/pagina.js', support.cypressJs)
    files.set('cypress/support/leitura.js', `// Leitura da página, a mesma do SentinelQA. Vai como texto porque roda dentro do site testado.\nexport default ${JSON.stringify(support.page)}\n`)
    files.set('cypress/support/e2e.js', "import { carregarDados, limparSimulacoes } from './pagina'\n\nbeforeEach(() => {\n  limparSimulacoes()\n  carregarDados()\n})\n")
    files.set('cypress.config.mjs', CYPRESS_CONFIG)
    files.set('package.json', json({ name: 'testes-de-automacao', private: true, type: 'module', scripts: { test: 'cypress run', abrir: 'cypress open' }, devDependencies: { cypress: '^16.7.0' } }))
  } else {
    files.set('apoio/pagina.js', `${support.page}\n`)
    if (target === 'selenium-ruby') {
      if (flows) files.set('recursos/fluxos.rb', flows)
      files.set('apoio/dados.rb', support.dadosRb)
      files.set('apoio/pagina.rb', support.paginaRb)
      files.set('spec/spec_helper.rb', SPEC_HELPER)
      files.set('.rspec', '-I .\n--format documentation\n')
      files.set('Gemfile', "source 'https://rubygems.org'\n\ngem 'rspec', '~> 3.13'\ngem 'selenium-webdriver', '~> 4.20'\n")
    } else {
      files.set('apoio/__init__.py', '')
      files.set('apoio/dados.py', support.dadosPy)
      files.set('apoio/pagina.py', target === 'playwright-python' ? support.playwrightPy : support.seleniumPy)
      if (target === 'robot') {
        if (flows) files.set('recursos/fluxos.resource', flows)
        files.set('apoio/SentinelQA.py', support.robotPy)
      } else {
        if (flows) files.set('fluxos.py', flows)
        files.set('conftest.py', target === 'playwright-python' ? CONFTEST_PLAYWRIGHT : CONFTEST_SELENIUM)
        files.set('pytest.ini', pytest)
      }
      files.set('requirements.txt', { 'playwright-python': 'pytest>=8\npytest-playwright>=0.7\n', 'selenium-python': 'pytest>=8\nselenium>=4.20\n', robot: 'robotframework>=7\nrobotframework-seleniumlibrary>=6.6\n' }[target])
    }
  }
  return { files, exported: content.tests.length, skipped, left }
}
