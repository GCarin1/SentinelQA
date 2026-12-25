/** Atalhos do aplicativo. A mesma lista alimenta os ouvintes, o painel F1, as dicas dos botões e as Configurações. */

export type Place = 'geral' | 'lista' | 'montar' | 'agente' | 'imagem'
export const PLACES: { id: Place; label: string }[] = [
  { id: 'geral', label: 'Em todo o aplicativo' },
  { id: 'lista', label: 'Testes e bugs' },
  { id: 'montar', label: 'Montar teste' },
  { id: 'agente', label: 'Agente' },
  { id: 'imagem', label: 'Imagem do bug' },
]

/** Teclas de fábrica. "Mod" é Ctrl no Windows e Cmd no Mac. */
export const SHORTCUTS = [
  { id: 'buscar', place: 'geral', label: 'Buscar na página', keys: 'Mod+F' },
  { id: 'buscar-tudo', place: 'geral', label: 'Buscar em tudo', keys: 'Mod+K' },
  { id: 'configuracoes', place: 'geral', label: 'Abrir Configurações', keys: 'Mod+,' },
  { id: 'barra', place: 'geral', label: 'Recolher ou abrir a barra lateral', keys: 'Mod+B' },
  { id: 'navegador', place: 'geral', label: 'Ir para Navegador', keys: 'Mod+1' },
  { id: 'aplicativo', place: 'geral', label: 'Ir para Aplicativo', keys: 'Mod+2' },
  { id: 'agente', place: 'geral', label: 'Ir para Agente', keys: 'Mod+3' },
  { id: 'testes', place: 'geral', label: 'Ir para Testes', keys: 'Mod+4' },
  { id: 'bugs', place: 'geral', label: 'Ir para Bugs', keys: 'Mod+5' },
  { id: 'proximo', place: 'lista', label: 'Próximo item', keys: 'Alt+ArrowDown' },
  { id: 'anterior', place: 'lista', label: 'Item anterior', keys: 'Alt+ArrowUp' },
  { id: 'executar', place: 'lista', label: 'Executar o teste aberto ou os marcados', keys: 'Mod+Enter' },
  { id: 'descer-passo', place: 'montar', label: 'Descer passo', keys: 'Alt+ArrowDown' },
  { id: 'subir-passo', place: 'montar', label: 'Subir passo', keys: 'Alt+ArrowUp' },
  { id: 'avancar', place: 'montar', label: 'Avançar um passo na depuração', keys: 'F10' },
] as const satisfies { id: string; place: Place; label: string; keys: string }[]
export type ShortcutId = (typeof SHORTCUTS)[number]['id']
export type KeyMap = Record<ShortcutId, string>

/** Não mudam. `panel` só aparece no painel: é o jeito comum de usar o controle. */
export const FIXED = [
  { id: 'ajuda', place: 'geral', label: 'Ver os atalhos', keys: 'F1' },
  { id: 'tema', place: 'geral', label: 'Voltar ao tema Grafite', keys: 'Mod+Alt+0' },
  { id: 'marcar', place: 'lista', label: 'Marcar todos', keys: 'Mod+A' },
  { id: 'fechar', place: 'lista', label: 'Fechar o detalhe', keys: 'Escape' },
  { id: 'pegar', place: 'montar', label: 'Pegar o passo pela alça', keys: 'Space', panel: true },
  { id: 'enviar', place: 'agente', label: 'Enviar', keys: 'Enter', panel: true },
  { id: 'quebrar', place: 'agente', label: 'Quebrar linha', keys: 'Shift+Enter', panel: true },
  { id: 'desfazer', place: 'imagem', label: 'Desfazer na imagem', keys: 'Mod+Z' },
] as const satisfies { id: string; place: Place; label: string; keys: string; panel?: boolean }[]
export type FixedId = (typeof FIXED)[number]['id']
export const FIXED_KEYS = Object.fromEntries(FIXED.map(({ id, keys }) => [id, keys])) as Record<FixedId, string>

const NAMED = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Enter', 'Space', 'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete', 'Backspace', 'Escape', 'Tab', 'Plus']
const FUNCTION = /^F([1-9]|1\d|2[0-4])$/
const single = (key: string) => [...key].length === 1

interface Pressed {
  key: string
  code: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
  isComposing?: boolean
  getModifierState?: (name: string) => boolean
}

function keyName({ key, code }: Pressed): string | null {
  // Com Shift ou em outro teclado, a mesma tecla escreve outro sinal.
  const digit = /^Digit(\d)$/.exec(code)
  if (digit) return digit[1]!
  // No Mac, Option troca a letra por um símbolo.
  const letter = /^Key([A-Z])$/.exec(code)
  if (letter && !/^[a-z]$/i.test(key)) return letter[1]!
  if (key === ' ') return 'Space'
  if (key === '+') return 'Plus'
  if (single(key)) return single(key.toUpperCase()) ? key.toUpperCase() : key
  return NAMED.includes(key) || FUNCTION.test(key) ? key : null
}

/** O que foi pressionado, como "Mod+F". Vazio enquanto só há Ctrl, Alt ou Shift, e quando o AltGr está escrevendo. */
export function keysOf(event: Pressed): string {
  const name = event.isComposing || event.getModifierState?.('AltGraph') ? null : keyName(event)
  if (!name) return ''
  return [(event.ctrlKey || event.metaKey) && 'Mod', event.altKey && 'Alt', event.shiftKey && 'Shift', name].filter(Boolean).join('+')
}

const MODIFIERS = ['Mod', 'Alt', 'Shift']
/** Null quando o texto não é uma combinação de teclas escrita do jeito guardado. */
function parse(keys: string): { mod: boolean; alt: boolean; key: string } | null {
  const parts = keys.split('+')
  const key = parts.pop()!
  const known = NAMED.includes(key) || FUNCTION.test(key) || (single(key) && !/\s/.test(key) && (key === key.toUpperCase() || !single(key.toUpperCase())))
  if (!known || parts.join() !== MODIFIERS.filter((name) => parts.includes(name)).join()) return null
  return { mod: parts.includes('Mod'), alt: parts.includes('Alt'), key }
}

const RESERVED = ['Mod+C', 'Mod+V', 'Mod+X', 'Mod+Z', 'Mod+Shift+Z', 'Mod+Y', 'Mod+A', 'Mod+Shift+V', 'Mod+Alt+0', 'Alt+F4', 'F1']
/** Movem o cursor ou apagam em qualquer campo. As de fábrica, com Alt e seta para cima ou para baixo, ficam. */
const WRITING = /^(Backspace|Delete|Insert|Home|End|ArrowLeft|ArrowRight|ArrowUp|ArrowDown)$/
/** O menu do Mac responde antes do aplicativo. */
const RESERVED_MAC = ['Mod+Q', 'Mod+W', 'Mod+H', 'Mod+Alt+H', 'Mod+M']

/** Por que estas teclas não servem para um atalho, ou null. */
export function keysProblem(keys: string, mac = false): string | null {
  const parts = parse(keys)
  if (!parts) return 'Esta tecla não serve para um atalho. Escolha outra.'
  const { mod, alt, key } = parts
  const [ctrl, option] = [showKeys('Mod', mac), showKeys('Alt', mac)]
  if (RESERVED.includes(keys) || (mac && RESERVED_MAC.includes(keys)) || (WRITING.test(key) && !(alt && /^Arrow(Up|Down)$/.test(key))) || key === 'Tab' || key === 'Escape') return `${showKeys(keys, mac)} já tem um uso fixo. Escolha outra.`
  if (!mod && !alt && !FUNCTION.test(key)) return `Use ${ctrl}, ${option} ou uma tecla de função, como F8. Uma letra sozinha atrapalharia a escrita.`
  // No ABNT2, o Windows entrega AltGr como Ctrl e Alt juntos.
  if (mod && alt && (single(key) || key === 'Plus')) return `${ctrl}+${option} escreve símbolos em alguns teclados. Escolha outra.`
  if (mac && alt && !mod && (single(key) || key === 'Plus')) return 'Option escreve símbolos no Mac. Junte Cmd ou escolha outra.'
  return null
}

const placeOf = (id: ShortcutId): Place => SHORTCUTS.find((item) => item.id === id)!.place
/** A lista e a montagem nunca estão juntas na tela. */
const meet = (a: ShortcutId, b: ShortcutId) => a !== b && (placeOf(a) === placeOf(b) || placeOf(a) === 'geral' || placeOf(b) === 'geral')
/** Quem já usa estas teclas no mesmo lugar. */
export const conflictsOf = (id: ShortcutId, keys: string, map: KeyMap): ShortcutId[] =>
  keys ? SHORTCUTS.map((item) => item.id).filter((other) => meet(id, other) && map[other] === keys) : []

/** Só o que vale do que foi guardado ou importado. Tecla inválida, repetida ou igual à de fábrica fica de fora. */
export function cleanShortcuts(saved: unknown): Partial<KeyMap> {
  const own: Partial<KeyMap> = {}
  if (typeof saved !== 'object' || saved === null) return own
  for (const { id, keys: usual } of SHORTCUTS) {
    const keys: unknown = Object.hasOwn(saved, id) ? (saved as Record<string, unknown>)[id] : undefined
    if (typeof keys !== 'string' || keys === usual || (keys && keysProblem(keys))) continue
    if (keys && conflictsOf(id, keys, own as KeyMap).length) continue
    own[id] = keys
  }
  return own
}

/** A tecla de cada ação agora. Uma tecla escolhida tira a mesma da ação que a tinha de fábrica. */
export function shortcutKeys(saved: unknown): KeyMap {
  const own = cleanShortcuts(saved)
  return Object.fromEntries(SHORTCUTS.map(({ id, keys }) => [id, own[id] ?? (conflictsOf(id, keys, own as KeyMap).length ? '' : keys)])) as KeyMap
}

/** O que guardar depois de dar estas teclas a uma ação. Quem as tinha fica sem tecla. */
export function assignKeys(saved: unknown, id: ShortcutId, keys: string): Partial<KeyMap> {
  const own = { ...cleanShortcuts(saved), [id]: keys }
  for (const other of conflictsOf(id, keys, shortcutKeys(saved))) own[other] = ''
  return cleanShortcuts(own)
}

const LABEL: Record<string, string> = { ArrowDown: '↓', ArrowUp: '↑', ArrowLeft: '←', ArrowRight: '→', Space: 'Espaço', Escape: 'Esc', PageUp: 'Page Up', PageDown: 'Page Down', Plus: '+' }
/** Como aparece na tela. */
export const showKeys = (keys: string, mac = false): string =>
  keys
    .split('+')
    .map((part) => (part === 'Mod' ? (mac ? 'Cmd' : 'Ctrl') : part === 'Alt' && mac ? 'Option' : (LABEL[part] ?? part)))
    .join('+')
/** Para o leitor de tela, no formato de `aria-keyshortcuts`. */
export const ariaKeys = (keys: string, mac = false): string => keys.replace('Mod', mac ? 'Meta' : 'Control')
