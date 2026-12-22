import { REFUSED } from '../shared/steps'
import { DESCRIBE_ELEMENT } from './browsers/inspect-element'

/**
 * Funções que rodam dentro da página testada. São enviadas como texto pelo
 * protocolo DevTools, por isso cada uma precisa ser autocontida.
 */

export const HELPERS = `
  const visible = (el) => {
    const rect = el.getBoundingClientRect()
    const css = getComputedStyle(el)
    return rect.width > 0 && rect.height > 0 && css.visibility !== 'hidden' && css.display !== 'none'
  }
  const clean = (text) => (text || '').replace(/\\s+/g, ' ').trim()
  const matches = (selector) => {
    const text = /^texto=([^|]*)\\|([\\s\\S]*)$/.exec(selector)
    try {
      return text
        ? [...document.querySelectorAll(text[1])].filter((el) => clean(el.innerText) === text[2])
        : [...document.querySelectorAll(selector)]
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
    (/^(input|select|textarea)$/.test(el.localName) ? '' : el.innerText) ||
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
    for (const attr of TEST_IDS) if (stable(el, attr)) add(attribute('', attr, stable(el, attr)))
    if (stable(el, 'id')) add('#' + CSS.escape(el.id))
    for (const attr of ['name', 'formcontrolname', 'aria-label', 'placeholder']) {
      const value = el.getAttribute(attr)
      if (!value) continue
      // "Notificações. 3 não lidas": o que vem antes da contagem não muda.
      const start = attr === 'aria-label' ? value.split(/\\d/)[0] : value
      if (start !== value && start.trim().length >= 8) add(attribute(el.localName, attr, start, '^='))
      if (!generated(value)) add(attribute(el.localName, attr, value))
    }
    const text = clean(el.innerText)
    if (text && text.length <= 80 && !/^(input|select|textarea)$/.test(el.localName)) add('texto=' + el.localName + '|' + text)
    const href = el.localName === 'a' && stable(el, 'href')
    if (href && !/^#|^javascript:|[?]/i.test(href)) add(attribute('a', 'href', href))
    if (stable(el, 'title')) add(attribute(el.localName, 'title', el.title))
    // A posição é o último recurso: numa mudança de tela ela aponta para outro elemento sem avisar.
    if (out.length) return out
    const path = []
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      // Contada a partir de um ancestral com nome próprio, ela resiste a mudanças no resto da página.
      const attr = node !== el && TEST_IDS.find((name) => stable(node, name))
      const anchor = attr ? attribute('', attr, stable(node, attr)) : node !== el && stable(node, 'id') ? '#' + CSS.escape(node.id) : null
      if (anchor && matches(anchor).length === 1) { path.unshift(anchor); break }
      const same = node.parentElement ? [...node.parentElement.children].filter((o) => o.localName === node.localName) : []
      path.unshift(node.localName + (same.length > 1 ? ':nth-of-type(' + (same.indexOf(node) + 1) + ')' : ''))
    }
    add(path.join(' > '))
    return out
  }
`

/** Lista o que dá para usar na página, com nomes e seletores candidatos. */
export const SNAPSHOT = `(() => {
  ${HELPERS}
  const query = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[contenteditable=""],[contenteditable=true],[onclick],' +
    ['button','link','checkbox','radio','tab','menuitem','option','switch','combobox','textbox'].map((r) => '[role=' + r + ']').join(',')
  ${DESCRIBE}
  const elements = [...document.querySelectorAll(query)].filter(visible).slice(0, 150).map((el) => ({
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
  return { url: location.href, title: document.title, text: (document.body ? document.body.innerText : '').slice(0, 6000), elements }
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
    const top = document.elementFromPoint(x, y)
    return Boolean(top && (top === el || el.contains(top) || top.contains(el) || (el.labels && [...el.labels].some((l) => l.contains(top)))))
  }
  const found = selectors.map(find)
  let el = found.find((hits) => hits.length === 1)?.[0]
  if (!el) {
    const many = found.filter((hits) => hits.length > 1 && hits.length <= 20)
    for (const hits of many) {
      const free = hits.filter((hit) => isReachable(hit, center(hit)))
      if (free.length === 1) { el = free[0]; break }
    }
    if (!el) {
      const count = Math.max(0, ...found.map((hits) => hits.length))
      return count ? { state: 'repetido', count } : { state: selectors.some((selector) => matches(selector).length) ? 'escondido' : 'ausente' }
    }
  }
  const { x, y } = center(el)
  window.__sentinelTarget = el
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') return { state: 'desabilitado' }
  return { state: isReachable(el, { x, y }) ? 'pronto' : 'encoberto', x, y, tag: el.localName, type: el.type || '' }
})()`

/** Prepara um campo para receber texto. Campos de data e afins recebem o valor direto. */
export const PREPARE_FILL = (value: string) => `(() => {
  const el = window.__sentinelTarget
  const value = ${JSON.stringify(value)}
  if (el.localName === 'input' && /^(checkbox|radio|file|submit|button|image|reset)$/.test(el.type)) return 'incompativel'
  if (el.localName !== 'input' && el.localName !== 'textarea' && !el.isContentEditable) return 'incompativel'
  if (/^(date|time|month|week|datetime-local|color|range)$/.test(el.type)) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    return el.value === value ? 'pronto' : 'incompativel'
  }
  el.focus()
  if (el.select) el.select()
  else getSelection().selectAllChildren(el)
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
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return 'pronto'
})()`

export const HAS_TEXT = (text: string) => `(() => {
  const clean = (value) => (value || '').replace(/\\s+/g, ' ').trim().toLowerCase()
  return clean(document.body && document.body.innerText).includes(clean(${JSON.stringify(text)}))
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
    return [...document.querySelectorAll('body *')]
      .filter((el) => el.innerText && clean(el.innerText).includes(wanted) && visible(el))
      .sort((a, b) => a.innerText.length - b.innerText.length || (a.contains(b) ? 1 : -1))[0]
  }
  const el = Array.isArray(place) ? place.map(find).find((all) => all.length === 1)?.[0] : byText()
  if (!el) return null
  const { top, left, bottom, right } = el.getBoundingClientRect()
  if (top < 0 || left < 0 || bottom > innerHeight || right > innerWidth) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
  return (${DESCRIBE_ELEMENT}).call(el)
})()`
