/**
 * Formas de achar um elemento, escritas como texto dentro de `selectors`:
 *
 * - `papel=<papel>|<nome>`: papel e nome acessível, como em getByRole;
 * - `rotulo=<rótulo>`: rótulo do campo, como em getByLabel;
 * - `texto=|<texto>`: o menor elemento com exatamente este texto, como em getByText;
 * - `texto=<tag>|<texto>`: formato de versões anteriores;
 * - `dentro=<onde> >> <qual>`: uma das formas acima, só dentro de outro elemento;
 * - `app-id=`, `app-descricao=`, `app-texto=<classe>|<texto>`, `app-dica=`, `app-caminho=` e `app-ponto=<x>|<y>`: um elemento de aplicativo Android. Ver `android.ts`;
 * - o resto é CSS.
 */
export type Locator =
  | { by: 'papel'; role: string; name: string }
  | { by: 'rotulo'; text: string }
  | { by: 'texto'; tag: string; text: string }
  | { by: 'teste'; id: string }
  | { by: 'dentro'; scope: Locator; inner: Locator }
  | { by: 'app'; how: keyof typeof APP; value: string }
  | { by: 'css'; css: string }

/** Formas de achar um elemento de aplicativo, com o nome que a pessoa vê. */
const APP = {
  id: 'Identificador',
  descricao: 'Descrição',
  texto: 'Texto',
  dica: 'Dica do campo',
  caminho: 'Posição na tela',
  ponto: 'Ponto da tela',
} as const

export function parseLocator(selector: string): Locator {
  const [, how, value] = /^app-(id|descricao|texto|dica|caminho|ponto)=([\s\S]*)$/.exec(selector) ?? []
  if (how) return { by: 'app', how: how as keyof typeof APP, value: value! }
  const [, kind, rest] = /^(papel|rotulo|texto|dentro)=([\s\S]*)$/.exec(selector) ?? []
  if (kind === 'rotulo') return { by: 'rotulo', text: rest! }
  if (kind === 'dentro') {
    const at = rest!.indexOf(' >> ')
    if (at > 0) return { by: 'dentro', scope: parseLocator(rest!.slice(0, at)), inner: parseLocator(rest!.slice(at + 4)) }
  } else if (kind) {
    const at = rest!.indexOf('|')
    const [first, text] = [rest!.slice(0, at), rest!.slice(at + 1)]
    if (at >= 0) return kind === 'papel' ? { by: 'papel', role: first, name: text } : { by: 'texto', tag: first, text }
  }
  const id = /^\[data-testid=("(?:[^"\\]|\\.)*")\]$/.exec(selector)
  return id ? { by: 'teste', id: JSON.parse(id[1]!) as string } : { by: 'css', css: selector }
}

/** Expressão do Playwright que acha o mesmo elemento. */
export function locatorCode(selector: string, js: (text: string) => string, from = 'page'): string {
  const code = (item: Locator, base: string): string => {
    switch (item.by) {
      case 'papel':
        return `${base}.getByRole(${JSON.stringify(item.role)}, { name: ${js(item.name)}, exact: true })`
      case 'rotulo':
        return `${base}.getByLabel(${js(item.text)}, { exact: true })`
      case 'texto':
        return item.tag ? `${base}.locator(${JSON.stringify(item.tag)}).filter({ hasText: ${js(item.text)} }).first()` : `${base}.getByText(${js(item.text)}, { exact: true })`
      case 'teste':
        return `${base}.getByTestId(${js(item.id)})`
      case 'dentro':
        return code(item.inner, code(item.scope, base))
      case 'app':
        throw new Error('Um elemento de aplicativo não existe em uma página.')
      case 'css':
        return `${base}.locator(${js(item.css)})`
    }
  }
  return code(parseLocator(selector), from)
}

/** Nomes dos papéis para pessoas. */
const ROLES: Record<string, string> = {
  button: 'botão',
  link: 'link',
  textbox: 'campo de texto',
  searchbox: 'campo de busca',
  spinbutton: 'campo de número',
  combobox: 'lista',
  listbox: 'lista',
  checkbox: 'caixa de seleção',
  radio: 'opção',
  switch: 'chave',
  slider: 'controle deslizante',
  heading: 'título',
  img: 'imagem',
  tab: 'aba',
  menuitem: 'item de menu',
  option: 'opção',
  dialog: 'janela',
  alert: 'aviso',
  status: 'aviso',
  navigation: 'navegação',
}

export const roleName = (role: string): string => ROLES[role] ?? role

/** Só a posição: aponta para outro elemento sem avisar quando a página muda. */
const isPosition = (css: string) => / > |:nth-/.test(css)

export interface LocatorText {
  /** Como o elemento é achado. */
  how: string
  detail: string
  fragile: boolean
}

export function describeLocator(selector: string): LocatorText {
  const item = parseLocator(selector)
  switch (item.by) {
    case 'papel':
      return { how: 'Tipo e nome', detail: `${roleName(item.role)} "${item.name}"`, fragile: false }
    case 'rotulo':
      return { how: 'Rótulo', detail: `"${item.text}"`, fragile: false }
    case 'texto':
      return { how: 'Texto', detail: `"${item.text}"`, fragile: false }
    case 'teste':
      return { how: 'Identificador de teste', detail: item.id, fragile: false }
    case 'dentro': {
      const inner = describeLocator(selector.slice(selector.indexOf(' >> ') + 4))
      return { ...inner, how: `${inner.how}, em uma parte da página`, detail: `${inner.detail} em ${describeLocator(selector.slice('dentro='.length, selector.indexOf(' >> '))).detail}` }
    }
    case 'app':
      return { how: APP[item.how], detail: item.how === 'texto' ? `"${item.value.slice(item.value.indexOf('|') + 1)}"` : item.value.replace('|', ', '), fragile: item.how === 'caminho' || item.how === 'ponto' }
    case 'css': {
      const fragile = isPosition(item.css)
      const how = fragile ? 'Posição na página' : /^\[data-(test|cy)=/.test(item.css) ? 'Identificador de teste' : 'Atributo da página'
      return { how, detail: item.css, fragile }
    }
  }
}

/** Dois alvos são o mesmo elemento quando o jeito preferido de um está entre os do outro. */
export const sameElement = (a: { selectors: string[] }, b: { selectors: string[] }): boolean =>
  (a.selectors[0] !== undefined && b.selectors.includes(a.selectors[0])) || (b.selectors[0] !== undefined && a.selectors.includes(b.selectors[0]))
