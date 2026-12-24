import { maskText } from './mask'

export interface ErrorEntry {
  at: string
  /** Pedido ou parte do aplicativo em que o erro apareceu. Vem do código, nunca da pessoa. */
  place: string
  message: string
  stack: string[]
}

export const MAX_ERRORS = 50
const MAX_MESSAGE = 300
const MAX_FRAMES = 12

const [ADDRESS, FOLDER, TEXT, NUMBER, NAME] = ['<endereço>', '<pasta>', '<texto>', '<número>', '<nome>']

/** Palavras das mensagens do Node, do Chromium e do SQLite, que não estão no código do aplicativo. */
const RUNTIME = `Error TypeError RangeError ReferenceError SyntaxError URIError EvalError AggregateError AbortError TimeoutError DOMException NotAllowedError
  Uncaught Cannot cannot Could could not read reading set setting properties property of undefined null is are was no such file or directory open unlink rename scandir lstat stat mkdir rmdir copyfile
  a an the function iterable constructor object Object has been destroyed Unexpected unexpected token end input in on at to from for with and
  JSON position permission denied operation permitted resource busy locked already exists too many files database disk image malformed full
  constraint failed UNIQUE NOT NULL table column fetch Failed failed load connect connection refused reset closed timeout timed out exceeded
  Maximum call stack size Invalid invalid argument value type must be received string number boolean instance array length URL Request request response aborted
  socket hang up network certificate promise rejected Script script execute expected assignment constant variable before initialization defined access`

/**
 * Deixa de um texto só o que é do próprio aplicativo. Os trechos conhecidos saem primeiro, e depois só ficam as palavras
 * que existem no código: um nome que ninguém previu não passa.
 */
export function cleanMessage(text: string, names: string[], words: ReadonlySet<string>): string {
  const cut = withoutNames(text.normalize('NFC'), names.map((name) => name.normalize('NFC'))).slice(0, 4000)
  const swapped = maskText(cut)
    .replace(/[\s\p{C}]+/gu, ' ')
    .replace(/"[^"]*"|“[^”]*”|«[^»]*»|`[^`]*`|(?<![\p{L}\p{N}])['‘][^'’]*['’](?![\p{L}\p{N}])/gu, (quoted) => (/^.(?:\w+:\/\/)/.test(quoted) ? ADDRESS : /^.(?:[A-Za-z]:[\\/]|[\\/~])/.test(quoted) ? FOLDER : TEXT))
    .replace(/[a-z][a-z\d+.-]*:\/\/\S+/gi, ADDRESS)
    .replace(/(?<![\p{L}\p{N}<])(?:[A-Za-z]:[\\/]|\\\\|~?\/)\S+/gu, FOLDER)
    .replace(/\d(?:[ .\-/()]*\d){4,}/g, NUMBER)
  const known = swapped.split(' ').filter(Boolean).map((chunk) => {
    const [, before = '', core = '', after = ''] = /^([("[{]*)(.*?)([)\]}.,;:!?…]*)$/u.exec(chunk) ?? []
    return core && !isKnown(core, words) ? NAME : before + core + after
  })
  return known.join(' ').replace(/<nome>(?: <nome>)+/g, NAME).slice(0, MAX_MESSAGE)
}

const isKnown = (core: string, words: ReadonlySet<string>): boolean =>
  [ADDRESS, FOLDER, TEXT, NUMBER, NAME].includes(core) ||
  /^(?:\d{1,3}(?:ms|s|px|%|MB|GB)?|(?:net::)?ERR_[A-Z_]+)$/.test(core) ||
  (/^\p{L}+(?:-\p{L}+)*$/u.test(core) && core.split('-').every((word) => words.has(word)))

/** Nomes e valores guardados pela pessoa, também quando são feitos de palavras comuns. */
function withoutNames(text: string, names: string[]): string {
  const known = [...new Set(names.map((name) => name.trim()))].filter((name) => name.length > 1).sort((a, b) => b.length - a.length)
  if (!known.length) return text
  const pattern = known.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')).join('|')
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}_])(?:${pattern})(?![\\p{L}\\p{N}_])`, 'giu'), NAME)
}

/** Linhas da pilha com a função e o arquivo do próprio aplicativo. O resto da linha pode ter o nome da pessoa na pasta. */
export function cleanStack(stack: string, words: ReadonlySet<string>): string[] {
  return stack
    .split('\n')
    .flatMap((line) => {
      const [, call = '', place, at] = /^\s+at (?:(.*) \()?(.*?):(\d+:\d+)\)?$/.exec(line) ?? []
      if (!place) return []
      const file = /^node:[a-z_/]+$/.test(place) ? place : /^(?:file:\/\/)?(?:[A-Za-z]:)?[\\/].*?[\\/]((?:index|mcp)(?:-[\w-]{8})?\.c?js)$/.exec(place)?.[1]
      const name = call.replace(/^(?:async|new) /, '')
      const known = file && name && name.split('.').every((word) => words.has(word))
      return [`${known ? `${name} ` : ''}(${file ?? FOLDER}:${file ? at : '?'})`]
    })
    .slice(0, MAX_FRAMES)
}

/** Palavras que aparecem no código do aplicativo, com as das mensagens do sistema. */
export const vocabulary = (code: string, extra: string[] = []): Set<string> =>
  new Set([...(code.match(/\p{L}+/gu) ?? []), ...RUNTIME.split(/\s+/), ...extra])

const STATES = {
  pronto: 'conectada',
  'sem-login': 'falta entrar na conta',
  'sem-chave': 'falta a chave',
  'nao-instalado': 'não instalada',
  desligado: 'desligada',
  incompativel: 'precisa de atenção',
} as const

export interface DiagnosticInfo {
  now: Date
  version: string
  testVersion: boolean
  /** Versões que a pessoa aceita receber. */
  beta: boolean
  system: string
  memory: { total: string; free: string }
  language: string
  window: { width: number; height: number }
  theme: 'padrao' | 'proprio' | 'sistema'
  tests: number
  bugs: number
  connections: { name: string; state: keyof typeof STATES }[]
  errors: ErrorEntry[]
}

const moment = (date: Date) => date.toLocaleString('pt-BR')

export function diagnosticText(info: DiagnosticInfo): string {
  const errors = info.errors.flatMap(({ at, place, message, stack }) => ['', `${moment(new Date(at))}, ${place}`, `  ${message}`, ...stack.map((line) => `    ${line}`)])
  return [
    'Diagnóstico do SentinelQA',
    `Gerado em ${moment(info.now)}`,
    '',
    `Versão: ${info.version}, ${info.testVersion ? 'de teste' : 'estável'}`,
    `Versões oferecidas: ${info.beta ? 'também as de teste' : 'só as estáveis'}`,
    `Sistema: ${info.system}`,
    `Memória: ${info.memory.total}, com ${info.memory.free} livres`,
    `Idioma: ${info.language}`,
    `Janela: ${info.window.width} x ${info.window.height}`,
    `Tema: ${{ padrao: 'padrão', proprio: 'próprio', sistema: 'como o computador' }[info.theme]}`,
    `Testes: ${info.tests}`,
    `Bugs: ${info.bugs}`,
    '',
    'Conexões de IA',
    ...info.connections.map(({ name, state }) => `  ${name}: ${STATES[state]}`),
    '',
    info.errors.length ? `Últimos erros: ${info.errors.length}` : 'Nenhum erro registrado.',
    ...errors,
    '',
  ].join('\n')
}
