import { measureTime } from '../shared/page-time'
import { REFUSED } from '../shared/steps'
import { DESCRIBE_ELEMENT } from './browsers/inspect-element'

/**
 * Funções que rodam dentro da página testada. São enviadas como texto pelo
 * protocolo DevTools, por isso cada uma precisa ser autocontida.
 */

export const HELPERS = `
  // Componentes web: o conteúdo de um shadow DOM aberto fica fora do documento, e a busca entra nele como o Playwright entra.
  /** Pai do elemento; dentro de um componente, o último pai é o próprio componente. */
  const above = (node) => node.parentElement || (node.parentNode && node.parentNode.host) || null
  /** Pai de quem aparece na tela: o conteúdo colocado em um componente fica dentro da parte que o mostra. */
  const around = (node) => node.assignedSlot || above(node)
  const chain = (node, up) => { const all = []; for (let at = node; at; at = up(at)) all.push(at); return all }
  const inside = (outer, node, up = above) => { for (let at = node; at; at = up(at)) if (at === outer) return true; return false }
  const nearest = (el, css) => chain(el, around).find((node) => node.matches(css)) || null
  // A lista vale só até o fim da tarefa em andamento, porque a página muda.
  let found = null
  const components = () => {
    if (found) return found
    const hosts = []
    const walk = (root) => { for (const el of root.querySelectorAll('*')) if (el.shadowRoot) { hosts.push(el); walk(el.shadowRoot) } }
    walk(document)
    const slots = hosts.flatMap((host) => [...host.shadowRoot.querySelectorAll('slot')])
    found = { hosts, holders: new Set(hosts.flatMap((host) => chain(host, above))), mixed: new Set([...hosts, ...slots].flatMap((node) => chain(node, around))), kept: new Map() }
    queueMicrotask(() => { found = null })
    return found
  }
  const rootsIn = (root) => [root, ...components().hosts.filter((host) => root === document || inside(root, host)).map((host) => host.shadowRoot)]
  /** Os elementos na ordem da página, com os de dentro dos componentes. */
  const everything = (css) => {
    if (!components().hosts.length) return [...document.querySelectorAll(css)]
    const out = []
    const walk = (root) => { for (const el of root.querySelectorAll('*')) { if (el.matches(css)) out.push(el); if (el.shadowRoot) walk(el.shadowRoot) } }
    walk(document)
    return out
  }
  /** Um caminho como "x-card > button" passa pela borda do componente, o que o CSS do navegador não faz. */
  const query = (css, root) => {
    const roots = rootsIn(root)
    if (roots.length === 1 && root.getRootNode() === document) return [...root.querySelectorAll(css)]
    const parts = css.trim().match(/(?:\\[(?:"(?:\\\\.|[^"\\\\])*"|[^\\]"])*\\]|\\((?:[^()"]|"[^"]*")*\\)|\\\\[0-9a-f]{1,6}\\s?|\\\\.|[^\\s>+~,[(\\\\])+|[>+~,]/gi) || []
    if (parts.includes(',')) {
      const groups = [[]]
      for (const part of parts) part === ',' ? groups.push([]) : groups.at(-1).push(part)
      return [...new Set(groups.flatMap((group) => query(group.join(' '), root)))]
    }
    if (parts.length < 2 || parts.some((part) => /^[+~]$/.test(part))) return roots.flatMap((item) => [...item.querySelectorAll(css)])
    const fits = (el, at) => {
      if (!el.matches(parts[at])) return false
      if (!at) return true
      const child = parts[at - 1] === '>'
      const parents = chain(above(el), above)
      return (child ? parents.slice(0, 1) : parents).some((parent) => fits(parent, child ? at - 2 : at - 1))
    }
    return roots.flatMap((item) => [...item.querySelectorAll(parts.at(-1))]).filter((el) => fits(el, parts.length - 1))
  }
  /** Guarda o que já foi calculado para a mesma página, até o fim da tarefa. */
  const once = (kind, key, make) => {
    const { kept } = components()
    if (!kept.has(kind)) kept.set(kind, new Map())
    const known = kept.get(kind)
    if (!known.has(key)) known.set(key, make())
    return known.get(key)
  }
  /** O que está dentro de um elemento na tela. */
  const contents = (node) => [...(node.localName === 'slot' ? node.assignedNodes({ flatten: true }) : (node.shadowRoot || node).childNodes)]
  /** Como innerText, com o texto dos componentes. */
  const shown = (el) => {
    const { mixed } = components()
    if (!el || !mixed.has(el)) return (el && el.innerText) || ''
    const read = (node) => {
      if (node.nodeType !== 1 || /^(script|style|noscript|template)$/.test(node.localName)) return ''
      const css = getComputedStyle(node)
      if (!css.display || css.display === 'none') return ''
      const text = mixed.has(node)
        ? contents(node).map((child) => (child.nodeType !== 3 ? read(child) : css.visibility === 'visible' ? child.data.replace(/\\s+/g, ' ') : '')).join('')
        : node.innerText || ''
      return /^(inline|contents)/.test(css.display) ? text : '\\n' + text + '\\n'
    }
    return read(el).replace(/\\s*\\n\\s*/g, '\\n').trim()
  }
  /** O elemento que recebe o clique neste ponto. */
  const topAt = (x, y) => {
    let top = document.elementFromPoint(x, y)
    while (top && top.shadowRoot) {
      const inner = top.shadowRoot.elementFromPoint(x, y)
      if (!inner || inner.getRootNode() !== top.shadowRoot) break
      top = inner
    }
    return top
  }
  const visible = (el) => {
    const rect = el.getBoundingClientRect()
    const css = getComputedStyle(el)
    return rect.width > 0 && rect.height > 0 && css.visibility !== 'hidden' && css.display !== 'none'
  }
  const clean = (text) => (text || '').replace(/\\s+/g, ' ').trim()
  const roleOf = (el) => {
    const written = (el.getAttribute('role') || '').trim().split(/\\s+/)[0]
    if (written) return written
    const tag = el.localName
    if (/^h[1-6]$/.test(tag)) return 'heading'
    if (tag === 'a') return el.hasAttribute('href') ? 'link' : ''
    if (tag === 'select') return el.multiple || el.size > 1 ? 'listbox' : 'combobox'
    if (tag === 'img') return el.getAttribute('alt') === '' ? '' : 'img'
    if (tag === 'input') {
      if (/^(button|submit|reset|image)$/.test(el.type)) return 'button'
      if (/^(text|email|tel|url|search)$/.test(el.type)) return el.list ? 'combobox' : el.type === 'search' ? 'searchbox' : 'textbox'
      return { checkbox: 'checkbox', radio: 'radio', range: 'slider', number: 'spinbutton' }[el.type] || ''
    }
    return { button: 'button', textarea: 'textbox', option: 'option', nav: 'navigation', main: 'main', dialog: 'dialog', table: 'table', progress: 'progressbar' }[tag] || ''
  }
  /** Texto como o leitor de tela lê: sem o que está escondido, com o texto das imagens e o que o CSS escreve. */
  const spoken = (node, own) => {
    if (node.nodeType === 3) return node.data
    if (node.nodeType !== 1 || node === own || /^(script|style|noscript|template)$/.test(node.localName)) return ''
    const css = getComputedStyle(node)
    if (node.getAttribute('aria-hidden') === 'true' || !css.display || css.display === 'none' || css.visibility === 'hidden') return ''
    const label = clean(node.getAttribute('aria-label'))
    if (label) return label
    if (node.localName === 'img') return node.alt || ''
    if (own && /^(input|select|textarea)$/.test(node.localName)) return node.localName === 'input' ? node.value : ''
    const written = (pseudo) => (/^"(.*)"$/.exec(getComputedStyle(node, pseudo).content) || ['', ''])[1]
    const text = written('::before') + contents(node).map((child) => spoken(child, own)).join('') + written('::after')
    return css.display === 'inline' ? text : ' ' + text + ' '
  }
  const NAMED_BY_CONTENT = /^(button|cell|checkbox|columnheader|gridcell|heading|link|menuitem|menuitemcheckbox|menuitemradio|option|radio|row|rowheader|switch|tab|tooltip|treeitem)$/
  const labelledBy = (el) => (el.getAttribute('aria-labelledby') || '').split(/\\s+/).map((id) => id && el.getRootNode().getElementById(id)).filter(Boolean)
  /** Nome acessível, para o mesmo elemento ser achado aqui e pelo getByRole do Playwright. */
  const accessibleName = (el) => once('nome', el, () => nameFor(el))
  const nameFor = (el) => {
    const by = labelledBy(el).map((item) => spoken(item, null)).join(' ')
    if (clean(by)) return clean(by)
    const button = el.localName === 'input' && /^(button|submit|reset|image)$/.test(el.type)
    return clean(
      clean(el.getAttribute('aria-label')) ||
      (!button && el.labels && el.labels.length ? clean([...el.labels].map((label) => spoken(label, el)).join(' ')) : '') ||
      (button ? (el.type === 'image' ? el.alt : el.value) || el.title || { submit: 'Submit', image: 'Submit', reset: 'Reset' }[el.type] : '') ||
      (el.localName === 'img' ? el.alt : '') ||
      (NAMED_BY_CONTENT.test(roleOf(el)) && !/^(input|select|textarea)$/.test(el.localName) ? clean(spoken(el, null)) : '') ||
      el.getAttribute('title') || (/^(input|textarea)$/.test(el.localName) ? el.placeholder : '')
    )
  }
  const written = (el) => {
    if (!components().holders.has(el)) return [...el.querySelectorAll('script,style,noscript')].reduce((text, inner) => text.replace(inner.textContent, ''), el.textContent)
    return [...el.childNodes, ...(el.shadowRoot ? el.shadowRoot.childNodes : [])]
      .map((node) => (node.nodeType === 3 ? node.data : node.nodeType === 1 && !/^(script|style|noscript)$/.test(node.localName) ? written(node) : '')).join('')
  }
  const rawText = (el) => once('texto', el, () => clean(written(el)))
  const labelsOf = (el) => [...[...(el.labels || []), ...labelledBy(el)].map(rawText), clean(el.getAttribute('aria-label'))].filter(Boolean)
  const ROLE_TAGS = { button: 'button,input', link: 'a', textbox: 'input,textarea', searchbox: 'input', spinbutton: 'input', checkbox: 'input', radio: 'input', slider: 'input', combobox: 'select,input', listbox: 'select', heading: 'h1,h2,h3,h4,h5,h6', img: 'img', option: 'option', navigation: 'nav', main: 'main', dialog: 'dialog', table: 'table', progressbar: 'progress' }
  const matches = (selector, root = document) => {
    const [, kind, rest] = /^(papel|rotulo|texto|dentro)=([\\s\\S]*)$/.exec(selector) || []
    const all = (css) => (root === document ? once('css', css, () => query(css, root)) : query(css, root))
    try {
      if (kind === 'dentro') {
        const at = rest.indexOf(' >> ')
        return [...new Set(matches(rest.slice(0, at), root).flatMap((scope) => matches(rest.slice(at + 4), scope)))]
      }
      if (kind === 'rotulo') return all('input,select,textarea,button,meter,progress,output,[aria-label],[aria-labelledby]').filter((el) => labelsOf(el).includes(rest))
      if (!kind) return all(selector)
      const at = rest.indexOf('|')
      const [first, text] = [rest.slice(0, at), rest.slice(at + 1)]
      if (kind === 'papel') {
        const css = [ROLE_TAGS[first], '[role~=' + JSON.stringify(first) + ']'].filter(Boolean).join(',')
        return all(css).filter((el) => roleOf(el) === first && !nearest(el, '[aria-hidden=true]') && accessibleName(el) === text)
      }
      if (first) return all(first).filter((el) => clean(shown(el)) === text)
      const whole = all('*').filter((el) => !/^(script|style|noscript|title|head|html)$/.test(el.localName) && (el.textContent.length >= text.length || components().holders.has(el)) && rawText(el) === text)
      return whole.filter((el) => !whole.some((other) => other !== el && inside(el, other)))
    } catch { return [] }
  }
  const find = (selector) => matches(selector).filter(visible)
`

/** Nome para pessoas e seletores candidatos de um elemento. Depende de HELPERS. */
export const DESCRIBE = `
  // Um rótulo que envolve o campo traz junto o texto dele (as opções de um select, por exemplo).
  const labelText = (el) => {
    if (!el.labels || !el.labels[0]) return ''
    const copy = el.labels[0].cloneNode(true)
    copy.querySelectorAll('input,select,textarea,button').forEach((field) => field.remove())
    return copy.textContent
  }
  const nameOf = (el) => clean(
    el.getAttribute('aria-label') ||
    labelText(el) ||
    (/^(input|select|textarea)$/.test(el.localName) ? '' : shown(el)) ||
    el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('alt') ||
    (el.querySelector('img[alt]') || { alt: '' }).alt ||
    (/^(submit|button)$/.test(el.type) ? el.value : '') || el.getAttribute('name') || el.id || el.localName
  ).slice(0, 80)
  // Partes geradas mudam a cada abertura: um número longo (até um CNPJ), um uuid ou letras e números sem sentido.
  const generated = (value) => /\\d{5,}|:r?\\w*:|«|[0-9a-f]{8}-[0-9a-f]{4}/i.test(value) ||
    value.split(/[-_:.\\s]/).some((part) => part.length >= 6 && /\\d[a-z]/i.test(part) && /^[a-z0-9]+$/i.test(part))
  const selectorsOf = (el) => {
    const out = []
    const add = (selector) => { const hits = find(selector); if (hits.length === 1 && hits[0] === el) out.push(selector) }
    const attribute = (tag, attr, value, operator = '=') => tag + '[' + attr + operator + JSON.stringify(value) + ']'
    const TEST_IDS = ['data-testid', 'data-test', 'data-cy']
    const stable = (node, attr) => { const value = node.getAttribute(attr); return value && !generated(value) ? value : null }
    /** Um nome com contagem, como "Notificações. 3 não lidas", muda sozinho e fica para o fim. */
    const counts = (name) => /\\d/.test(name) && name.split(/\\d/)[0].trim().length >= 8
    const usable = (name) => name && name.length <= 80 && !generated(name) && !/[\\ue000-\\uf8ff]| >> /.test(name)
    const role = roleOf(el)
    const name = accessibleName(el)
    const isField = /^(input|select|textarea)$/.test(el.localName)
    // A ordem do Playwright: o que a pessoa enxerga vem antes do que só está no código.
    const seen = [
      role && usable(name) && !counts(name) && 'papel=' + role + '|' + name,
      ...labelsOf(el).slice(0, 1).filter((label) => (isField || role) && usable(label) && !counts(label)).map((label) => 'rotulo=' + label),
      !isField && usable(rawText(el)) && !counts(rawText(el)) && 'texto=|' + rawText(el),
    ].filter(Boolean)
    seen.forEach(add)
    for (const attr of TEST_IDS) if (stable(el, attr)) add(attribute('', attr, stable(el, attr)))
    if (!out.length) {
      // O nome se repete na página: vale dentro da menor parte com nome próprio em que ele é único.
      for (let node = above(el); node && !out.length; node = above(node)) {
        const attr = TEST_IDS.find((item) => stable(node, item))
        const title = /^(dialog|navigation|region|form|table)$/.test(roleOf(node)) && accessibleName(node)
        const scope = attr ? attribute('', attr, stable(node, attr)) : stable(node, 'id') ? '#' + CSS.escape(node.id) : usable(title) ? 'papel=' + roleOf(node) + '|' + title : null
        if (scope && matches(scope).length === 1) seen.forEach((selector) => add('dentro=' + scope + ' >> ' + selector))
      }
    }
    if (stable(el, 'id')) add('#' + CSS.escape(el.id))
    for (const attr of ['name', 'formcontrolname', 'aria-label', 'placeholder']) {
      const value = el.getAttribute(attr)
      if (!value) continue
      // "Notificações. 3 não lidas": o que vem antes da contagem não muda.
      const start = attr === 'aria-label' ? value.split(/\\d/)[0] : value
      if (start !== value && start.trim().length >= 8) add(attribute(el.localName, attr, start, '^='))
      if (!generated(value)) add(attribute(el.localName, attr, value))
    }
    const text = clean(shown(el))
    if (text && text.length <= 80 && !isField) add('texto=' + el.localName + '|' + text)
    const href = el.localName === 'a' && stable(el, 'href')
    if (href && !/^#|^javascript:|[?]/i.test(href)) add(attribute('a', 'href', href))
    if (stable(el, 'title')) add(attribute(el.localName, 'title', el.title))
    // A posição é o último recurso: numa mudança de tela ela aponta para outro elemento sem avisar.
    if (out.length) return out
    const path = []
    for (let node = el; node; node = above(node)) {
      // Contada a partir de um ancestral com nome próprio, ela resiste a mudanças no resto da página.
      const attr = node !== el && TEST_IDS.find((name) => stable(node, name))
      const anchor = attr ? attribute('', attr, stable(node, attr)) : node !== el && stable(node, 'id') ? '#' + CSS.escape(node.id) : null
      if (anchor && matches(anchor).length === 1) { path.unshift(anchor); break }
      const same = [...node.parentNode.children].filter((o) => o.localName === node.localName)
      path.unshift(node.localName + (same.length > 1 ? ':nth-of-type(' + (same.indexOf(node) + 1) + ')' : ''))
    }
    add(path.join(' > '))
    return out
  }
`

/** Lista o que dá para usar na página, com nomes e seletores candidatos. */
export const SNAPSHOT = `(() => {
  ${HELPERS}
  const useful = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[contenteditable=""],[contenteditable=true],[onclick],' +
    ['button','link','checkbox','radio','tab','menuitem','option','switch','combobox','textbox'].map((r) => '[role=' + r + ']').join(',')
  ${DESCRIBE}
  const elements = everything(useful).filter(visible).slice(0, 150).map((el) => ({
    kind: el.getAttribute('role') || (el.localName === 'input' ? 'input ' + el.type : el.localName),
    label: nameOf(el),
    value: el.type === 'password' ? (el.value ? '(preenchida)' : '')
      : el.localName === 'select' ? clean(el.selectedOptions[0] && el.selectedOptions[0].text)
      : /^(checkbox|radio)$/.test(el.type) ? (el.checked ? 'marcado' : 'desmarcado')
      : typeof el.value === 'string' && el.localName !== 'button' ? el.value.slice(0, 80) : '',
    options: el.localName === 'select' ? [...el.options].slice(0, 30).map((o) => clean(o.text)) : [],
    disabled: Boolean(el.disabled) || el.getAttribute('aria-disabled') === 'true',
    notes: [
      el.required && 'obrigatório',
      el.maxLength > 0 && 'máximo de ' + el.maxLength + ' caracteres',
      el.minLength > 0 && 'mínimo de ' + el.minLength + ' caracteres',
      el.localName === 'input' && el.min && 'mínimo ' + el.min,
      el.localName === 'input' && el.max && 'máximo ' + el.max,
      el.pattern && 'formato ' + el.pattern,
      el.matches(${JSON.stringify(REFUSED)}) && 'recusado' + (el.validationMessage ? ': ' + el.validationMessage : ''),
    ].filter(Boolean),
    selectors: selectorsOf(el),
  })).filter((el) => el.selectors.length)
  return { url: location.href, title: document.title, text: shown(document.body).slice(0, 6000), elements }
})()`

/**
 * Acha o elemento e diz se ele está pronto para uso. Vale o primeiro seletor que aponta para um só elemento visível.
 * Se todos apontam para mais de um, vale o único que não está atrás de outro.
 */
export const LOCATE = (selectors: string[]) => `(() => {
  ${HELPERS}
  const selectors = ${JSON.stringify(selectors)}
  const center = (el) => {
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
    const rect = el.getBoundingClientRect()
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  }
  const isReachable = (el, { x, y }) => {
    const top = topAt(x, y)
    return Boolean(top && (inside(el, top, around) || inside(top, el, around) || (el.labels && [...el.labels].some((l) => inside(l, top, around)))))
  }
  const hitsOf = selectors.map(find)
  let el = hitsOf.find((hits) => hits.length === 1)?.[0]
  if (!el) {
    const many = hitsOf.filter((hits) => hits.length > 1 && hits.length <= 20)
    for (const hits of many) {
      const free = hits.filter((hit) => isReachable(hit, center(hit)))
      if (free.length === 1) { el = free[0]; break }
    }
    if (!el) {
      const count = Math.max(0, ...hitsOf.map((hits) => hits.length))
      return count ? { state: 'repetido', count } : { state: selectors.some((selector) => matches(selector).length) ? 'escondido' : 'ausente' }
    }
  }
  const { x, y } = center(el)
  window.__sentinelTarget = el
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') return { state: 'desabilitado' }
  const reached = isReachable(el, { x, y })
  const top = reached ? null : topAt(x, y)
  return { state: reached ? 'pronto' : 'encoberto', ...(top && { by: ((top.closest('[aria-label]') || top).getAttribute('aria-label') || shown(top)).replace(/\\s+/g, ' ').trim().slice(0, 60) }), x, y, tag: el.localName, type: el.type || '' }
})()`

/** Troca o elemento achado pelo campo de arquivo dele, que costuma ficar escondido atrás de um botão ou de um rótulo. */
export const FIND_FILE = `(() => {
  ${HELPERS}
  const at = window.__sentinelTarget
  const label = nearest(at, 'label')
  let field = at.localName === 'input' && at.type === 'file' ? at : label && label.control && label.control.type === 'file' ? label.control : null
  for (let node = at; node && !field; node = around(node)) {
    const all = [...(node.shadowRoot || node).querySelectorAll('input[type=file]')]
    if (all.length > 1) return 'varios'
    field = all[0] || null
  }
  if (!field) return 'ausente'
  window.__sentinelTarget = field
  return 'pronto'
})()`

/** Prepara um campo para receber texto. Campos de data e afins recebem o valor direto. */
export const PREPARE_FILL = (value: string) => `(() => {
  const el = window.__sentinelTarget
  const value = ${JSON.stringify(value)}
  if (el.localName === 'input' && /^(checkbox|radio|file|submit|button|image|reset)$/.test(el.type)) return 'incompativel'
  if (el.localName !== 'input' && el.localName !== 'textarea' && !el.isContentEditable) return 'incompativel'
  if (/^(date|time|month|week|datetime-local|color|range)$/.test(el.type)) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    return el.value === value ? 'pronto' : 'incompativel'
  }
  el.focus()
  if (el.select) el.select()
  else if (el.getRootNode() === document) getSelection().selectAllChildren(el)
  else document.execCommand('selectAll')
  document.execCommand('delete')
  return 'digitar'
})()`

export const SELECT_OPTION = (label: string) => `(() => {
  const el = window.__sentinelTarget
  const clean = (text) => (text || '').replace(/\\s+/g, ' ').trim()
  if (el.localName !== 'select') return 'incompativel'
  const option = [...el.options].find((o) => clean(o.text) === ${JSON.stringify(label)} || o.value === ${JSON.stringify(label)})
  if (!option) return 'ausente'
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, option.value)
  el.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return 'pronto'
})()`

export const HAS_TEXT = (text: string) => `(() => {
  ${HELPERS}
  const lower = (value) => clean(value).toLowerCase()
  return lower(shown(document.body)).includes(lower(${JSON.stringify(text)}))
})()`

/** O último elemento achado mostra o texto. Num campo, vale o que está escrito nele. */
export const TARGET_HAS = (text: string) => `(() => {
  ${HELPERS}
  const lower = (value) => clean(value).toLowerCase()
  const el = window.__sentinelTarget
  const text = el.localName === 'select' ? el.selectedOptions[0] && el.selectedOptions[0].text : /^(input|textarea)$/.test(el.localName) ? el.value : shown(el)
  return lower(text).includes(lower(${JSON.stringify(text)}))
})()`

/** O que a página oferece para guardar em uma tela: onde se age e o que se confere. */
export const PAGE_ELEMENTS = `(() => {
  ${HELPERS}
  ${DESCRIBE}
  const useful = 'a[href],button,input:not([type=hidden]),select,textarea,summary,h1,h2,h3,img[alt]:not([alt=""]),[contenteditable=""],[contenteditable=true],[data-testid],' +
    ['button','link','checkbox','radio','tab','menuitem','switch','combobox','textbox','alert','status'].map((r) => '[role=' + r + ']').join(',')
  return everything(useful).filter(visible).slice(0, 200).map((el) => {
    const selectors = selectorsOf(el)
    return { name: nameOf(el), kind: roleOf(el) || '', selectors, counts: selectors.map((selector) => find(selector).length) }
  }).filter((el) => el.selectors.length)
})()`

/** Quantos elementos visíveis cada forma de achar encontra, na ordem delas. */
export const COUNT_MATCHES = (elements: string[][]) => `(() => {
  ${HELPERS}
  return ${JSON.stringify(elements)}.map((selectors) => selectors.map((selector) => find(selector).length))
})()`

export const IS_REFUSED = `window.__sentinelTarget.matches(${JSON.stringify(REFUSED)})`

/** Onde está o defeito de tela: os seletores de um elemento da lista ou um texto que aparece na página. */
export type DefectPlace = string[] | string

/** Descreve o elemento com defeito e o traz para a tela. Null quando ele não é mais encontrado. */
export const FIND_DEFECT = (place: DefectPlace) => `(() => {
  ${HELPERS}
  const place = ${JSON.stringify(place)}
  const byText = () => {
    const wanted = clean(place)
    // O menor bloco que contém o texto.
    return everything('*')
      .filter((el) => !/^(html|head|body)$/.test(el.localName) && !el.closest('head'))
      .map((el) => ({ el, text: clean(shown(el)) }))
      .filter(({ el, text }) => text.includes(wanted) && visible(el))
      .sort((a, b) => a.text.length - b.text.length || (inside(a.el, b.el) ? 1 : -1))[0]?.el
  }
  const el = Array.isArray(place) ? place.map(find).find((all) => all.length === 1)?.[0] : byText()
  if (!el) return null
  const { top, left, bottom, right } = el.getBoundingClientRect()
  if (top < 0 || left < 0 || bottom > innerHeight || right > innerWidth) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
  return (${DESCRIBE_ELEMENT}).call(el)
})()`

/** O que uma ação vai acionar, lido da página na hora, e não do que a IA disse. */
const TOUCH = `
  ${HELPERS}
  const CONTROL = 'a,area,button,summary,input,select,textarea,option,[onclick],[contenteditable=""],[contenteditable=true],' +
    ['button', 'link', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'option', 'switch', 'treeitem', 'checkbox', 'radio', 'textbox', 'combobox'].map((role) => '[role=' + role + ']').join(',')
  const BUTTONS = 'button,input,[role=button]'
  const isButton = (el) => el.localName === 'button' || (el.localName === 'input' && /^(button|submit|reset|image)$/.test(el.type))
  /** Usar um campo não aciona o que o rótulo dele diz. */
  const isField = (el) => !isButton(el) && !/^(a|area|summary)$/.test(el.localName) &&
    (/^(input|select|textarea)$/.test(el.localName) || /^(textbox|searchbox|combobox|spinbutton|checkbox|radio|slider|listbox)$/.test(roleOf(el)) || (el.isContentEditable && !/^(button|link|menuitem)/.test(roleOf(el))))
  const isControl = (el) => el.matches(CONTROL) || el.localName.includes('-')
  const within = (el) => contents(el).flatMap((node) => (node.nodeType === 1 ? [node, ...within(node)] : []))
  const attributes = (el) => ['aria-label', 'title', 'alt'].map((name) => el.getAttribute(name))
  /** Tudo o que serve de nome: um botão só com ícone pode ter o nome no desenho, na dica ou só no código. */
  const namesOf = (el) => {
    const inner = within(el)
    const named = isButton(el) || /^(a|area|summary|option)$/.test(el.localName) || NAMED_BY_CONTENT.test(roleOf(el))
    const text = shown(el)
    const described = (el.getAttribute('aria-describedby') || '').split(/\\s+/).map((id) => id && el.getRootNode().getElementById(id)).filter(Boolean)
    const names = [
      accessibleName(el), ...attributes(el),
      ...(named || (text.length <= 120 && !inner.some((node) => isControl(node))) ? [text, clean(spoken(el, null))] : []),
      ...(named ? inner.flatMap((node) => [...attributes(node), node.localName === 'title' ? node.textContent : '']) : []),
      isButton(el) && el.localName === 'input' ? el.value : '',
      ...described.map(rawText),
    ].map(clean).filter(Boolean)
    // Um bloco que só envolve outros controles não é o que está sendo acionado.
    if (names.length || (!named && inner.some((node) => isControl(node)))) return names
    return ['data-testid', 'data-test', 'data-cy', 'data-action', 'name', 'id', 'class'].map((name) => clean(el.getAttribute(name))).filter(Boolean)
  }
  /** O lugar do elemento e o texto em volta: o mesmo botão em outra linha é outro elemento. */
  const keyOf = (el) => {
    const path = chain(el, above).map((node) => node.localName + [...(node.parentNode ? node.parentNode.children : [])].indexOf(node)).join('<')
    const place = nearest(above(el) || el, 'tr,li,article,dialog,form,[role=row],[role=listitem],[role=dialog]') || above(el) || el
    return path + '|' + rawText(place).slice(0, 400)
  }
  const item = (el) => ({ names: namesOf(el), key: keyOf(el) })
  const formOf = (el) => el.form || nearest(el, 'form')
  const submits = (el) => (el.localName === 'button' && el.type === 'submit') || (el.localName === 'input' && /^(submit|image)$/.test(el.type))
  const buttonsOf = (form) => everything(BUTTONS).filter((el) => (el.localName === 'input' ? isButton(el) : true) && formOf(el) === form)
  const resolve = (address) => { try { return new URL(address, document.baseURI).href } catch { return '' } }
  const hrefOf = (el) => { const href = el.getAttribute('href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href'); return /^(a|area)$/.test(el.localName) && href && !href.startsWith('#') ? resolve(href) : '' }
  const actionOf = (form, button) => resolve((button && button.getAttribute('formaction')) || form.getAttribute('action') || location.href)
  const sending = (form, button) => {
    const method = ((button && button.getAttribute('formmethod')) || form.getAttribute('method') || 'get').toLowerCase()
    return method === 'dialog' ? [] : [{ url: actionOf(form, button), get: method !== 'post' }]
  }
  /** Endereços a que o elemento leva. "get" diz que abrir o endereço faria o mesmo. */
  const leadsTo = (el) => {
    const form = submits(el) && formOf(el)
    const href = hrefOf(el)
    return [...(href ? [{ url: href, get: true }] : []), ...(form ? sending(form, el) : [])]
  }
  const isFrame = (el) => /^(iframe|frame|object|embed)$/.test(el.localName)
  const answer = (els, field, blind = false) => ({ items: [...new Set(els)].map(item), field, blind, urls: els.flatMap(leadsTo) })
`

/** O que o clique neste ponto aciona: o elemento escolhido e o que está de fato sob o ponto. */
export const CLICK_TOUCH = (x: number, y: number) => `(() => {
  ${TOUCH}
  const target = window.__sentinelTarget
  const top = topAt(${x}, ${y}) || target
  const all = [...new Set([...chain(top, around), ...chain(target, around)])].filter((el) => isControl(el) || el === target)
  // Um rótulo passa o clique para o que ele nomeia.
  const labelled = chain(top, around).filter((el) => el.localName === 'label' && el.control).map((el) => el.control)
  return answer([...all, ...labelled].filter((el) => !isField(el)), isField(target), isFrame(top))
})()`

/** O que Enter aciona a partir do elemento em foco: ele mesmo, o item marcado de um menu ou o envio do formulário. */
export const ENTER_TOUCH = `(() => {
  ${TOUCH}
  let el = document.activeElement
  while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement
  if (!el || el === document.body) return answer([], false)
  const marked = el.getAttribute('aria-activedescendant')
  const active = marked && el.getRootNode().getElementById(marked)
  const own = chain(el, around).filter((node) => isControl(node) && !isField(node))
  const pressed = [...(active ? [active] : []), ...own]
  if (!isField(el)) return answer(pressed, false, isFrame(el))
  const form = formOf(el)
  if (form) {
    const buttons = buttonsOf(form)
    const first = buttons.find(submits)
    const found = answer([...pressed, ...(first ? [first] : buttons)], true)
    return first ? found : { ...found, urls: [...found.urls, ...sending(form, null)] }
  }
  // Sem formulário, o código da página costuma tratar Enter como o botão ao lado do campo.
  const near = chain(el, above).slice(1).map((node) => everything(BUTTONS).filter((button) => (button.localName !== 'input' || isButton(button)) && visible(button) && inside(node, button))).find((buttons) => buttons.length)
  return answer([...pressed, ...(near && near.length <= 3 ? near : [])], true)
})()`

/** A opção que o passo escolhe. Sem valor, a que a seta alcança na lista em foco. */
export const OPTION_TOUCH = (value: string | null, step = 0) => `(() => {
  ${TOUCH}
  let el = ${value === null ? 'document.activeElement' : 'window.__sentinelTarget'}
  if (${value === null}) while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement
  if (!el || el.localName !== 'select') return answer([], true)
  const wanted = ${JSON.stringify(value)}
  // Como o navegador, a seta pula o que está desabilitado.
  const next = (at) => { do at += ${step || 1}; while (el.options[at] && (el.options[at].disabled || (el.options[at].parentNode.localName === 'optgroup' && el.options[at].parentNode.disabled))); return el.options[at] }
  const option = wanted === null ? next(el.selectedIndex) : [...el.options].find((o) => clean(o.text) === wanted || o.value === wanted)
  if (!option) return answer([], true)
  return { items: [{ names: [option.text, option.label].map(clean).filter(Boolean), key: keyOf(option) }], field: true, blind: false, urls: [] }
})()`

/** Links e envios da página que levam a este endereço. */
export const LEADING_TO = (url: string, get: boolean) => `(() => {
  ${TOUCH}
  const plain = (address) => address.replace(/[#].*$/, '')
  return everything('a,area,button,input').filter((el) => leadsTo(el).some((way) => way.get === ${get} && plain(way.url) === plain(${JSON.stringify(url)}))).slice(0, 50).map(item)
})()`

/** As leituras acima em um objeto só, para o código exportado agir na página como o aplicativo age. */
export const PAGE_SCRIPT = (() => {
  const mark = '@entrada@'
  /** O texto recebido vira o parâmetro, e as funções de leitura aparecem uma vez. */
  const open = (script: string, value: unknown = mark) => script.replace(HELPERS, '').replaceAll(JSON.stringify(value), 'entrada')
  return `(() => {
  ${HELPERS}
  return {
    localizar: (entrada) => ${open(LOCATE([mark]), [mark])},
    preparar: (entrada) => ${open(PREPARE_FILL(mark))},
    arquivo: () => ${open(FIND_FILE)},
    escolher: (entrada) => ${open(SELECT_OPTION(mark))},
    temTexto: (entrada) => ${open(HAS_TEXT(mark))},
    temValor: (entrada) => ${open(TARGET_HAS(mark))},
    recusado: () => ${IS_REFUSED},
    tempo: (entrada) => ${measureTime('entrada')},
    /** O que muda quando alguém entra no sistema, fora os cookies. */
    guardado: () => location.href + JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
    // A página carregou e nenhuma resposta chegou no último meio segundo.
    parada: () => document.readyState === 'complete' && performance.now() - Math.max(0, ...performance.getEntriesByType('resource').map((item) => item.responseEnd)) > 500,
  }
})()`
})()
