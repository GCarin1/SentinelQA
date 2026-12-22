/**
 * Roda dentro da página testada, com `this` igual ao elemento escolhido.
 * Precisa ser autocontida: é enviada como texto pelo protocolo DevTools.
 */
export const DESCRIBE_ELEMENT = `function () {
  const el = this.nodeType === 1 ? this : this.parentElement
  const unique = (selector) => {
    try { return el.getRootNode().querySelectorAll(selector).length === 1 } catch { return false }
  }
  const attr = (node, name) => {
    const value = node.getAttribute(name)
    return value ? '[' + name + '=' + JSON.stringify(value) + ']' : null
  }
  const selector = () => {
    if (el.id && unique('#' + CSS.escape(el.id))) return '#' + CSS.escape(el.id)
    for (const name of ['data-testid', 'data-test', 'data-cy', 'name', 'aria-label']) {
      const candidate = attr(el, name)
      if (candidate && unique(el.localName + candidate)) return el.localName + candidate
    }
    const path = []
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      if (node !== el && node.id) {
        path.unshift('#' + CSS.escape(node.id))
      } else {
        const same = node.parentElement
          ? [...node.parentElement.children].filter((other) => other.localName === node.localName)
          : []
        path.unshift(node.localName + (same.length > 1 ? ':nth-of-type(' + (same.indexOf(node) + 1) + ')' : ''))
      }
      if (unique(path.join(' > '))) break
    }
    return path.join(' > ')
  }
  const round = (value) => Math.round(value * 100) / 100
  const rect = el.getBoundingClientRect()
  const css = getComputedStyle(el)
  const clone = el.cloneNode(false)
  if (clone.type === 'password') clone.removeAttribute('value')
  const isPassword = el.localName === 'input' && el.type === 'password'
  return {
    selector: selector(),
    tag: el.localName,
    text: isPassword ? '' : (el.innerText || '').trim().slice(0, 300),
    html: (el.children.length ? clone.outerHTML : isPassword ? clone.outerHTML : el.outerHTML).slice(0, 2000),
    box: { x: round(rect.x), y: round(rect.y), width: round(rect.width), height: round(rect.height) },
    styles: {
      Margem: css.margin,
      Preenchimento: css.padding,
      Fonte: css.fontSize + ' ' + css.fontFamily,
      Cor: css.color,
      Fundo: css.backgroundColor,
    },
  }
}`
