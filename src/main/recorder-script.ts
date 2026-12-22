import { DESCRIBE, HELPERS } from './driver-scripts'

/** Função que a página chama a cada ação. Só existe no contexto isolado, fora do alcance do site. */
export const BINDING = 'sentinelRecord'

/** Roda em cada página aberta durante a gravação, em um contexto separado do código do site. */
export const RECORDER = `(() => {
  if (window !== top || window.__sentinelRecorder) return
  window.__sentinelRecorder = true
  ${HELPERS}
  ${DESCRIBE}
  const send = (event) => typeof ${BINDING} === 'function' && ${BINDING}(JSON.stringify(event))
  const warn = (reason) => send({ type: 'aviso', reason })
  const interactive = 'a[href],button,input,summary,' +
    ['button','link','checkbox','radio','tab','menuitem','option','switch'].map((r) => '[role=' + r + ']').join(',')
  const listLike = '[role=combobox],[aria-autocomplete],[aria-haspopup],[role=menu],[role=listbox],[role=menuitem],[role=option]'
  const known = new WeakMap()
  const secrets = new WeakSet()
  let enterInField = false
  let labelled = null

  /** O elemento real da ação, ou null quando não dá para gravar. */
  const elementOf = (event) => {
    const el = event.composedPath()[0]
    if (!event.isTrusted || !el || el.nodeType !== 1) return null
    if (el.getRootNode() === document) return el
    if (event.type !== 'keydown' && event.type !== 'focusin') warn('sombra')
    return null
  }
  /** Campo de texto em que a ação aconteceu. */
  const fieldOf = (el) => {
    if (el.isContentEditable) {
      while (el.parentElement && el.parentElement.isContentEditable) el = el.parentElement
      return el
    }
    if (el.localName === 'textarea') return el
    return el.localName === 'input' && !/^(checkbox|radio|file|submit|button|image|reset)$/.test(el.type) ? el : null
  }
  const describe = (el) => {
    if (!known.has(el)) known.set(el, { label: nameOf(el), selectors: selectorsOf(el) })
    const target = known.get(el)
    return target.selectors.length ? target : null
  }
  /** O elemento clicado, ou o ancestral mais próximo que dá para achar de novo. */
  const reachable = (el) => {
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      const selectors = selectorsOf(node)
      if (selectors.length) return { label: nameOf(node), selectors }
    }
    return null
  }

  addEventListener('focusin', (event) => {
    const el = elementOf(event)
    const field = el && fieldOf(el)
    if (!field) return
    known.delete(field)
    describe(field)
    // Continua sendo senha mesmo que a página ofereça "mostrar senha".
    if (field.type === 'password' || /password/.test(field.autocomplete || '')) secrets.add(field)
  }, true)

  addEventListener('click', (event) => {
    const el = elementOf(event)
    if (!el) return
    // Enter em um campo faz o navegador "clicar" no botão do formulário. A tecla já foi gravada.
    if (enterInField && event.detail === 0) return
    if (labelled === el) { labelled = null; return }
    labelled = null
    const action = el.closest(interactive)
    const label = el.closest('label')
    if (label && label.control && label.control !== el && !(action && label.contains(action))) {
      // O navegador repete o clique no campo do rótulo. Vale um dos dois: o do campo, se ele estiver à vista.
      if (visible(label.control)) return
      labelled = label.control
      const target = reachable(label)
      return void (target ? send({ type: 'clicar', target }) : warn('elemento'))
    }
    const field = fieldOf(el)
    if (field) {
      const target = describe(field)
      return void (target ? send({ type: 'clicar', target }) : warn('elemento'))
    }
    if (el.closest('select')) return
    if (el.localName === 'input' && el.type === 'file') return warn('arquivo')
    if (!action) {
      // Um clique no vazio não faz nada, e repeti-lo no centro do bloco poderia acertar outra coisa.
      if (el === document.body || el === document.documentElement) return
      if (el.children.length && getComputedStyle(el).cursor !== 'pointer') return
    }
    const target = reachable(action || el)
    if (target) send({ type: 'clicar', target })
    else warn('elemento')
  }, true)

  addEventListener('input', (event) => {
    const el = elementOf(event)
    const field = el && fieldOf(el)
    if (!field) return
    const target = describe(field)
    if (!target) return warn('elemento')
    if (field.type === 'password') secrets.add(field)
    send({ type: 'preencher', target, value: field.isContentEditable ? field.innerText : field.value, secret: secrets.has(field) })
  }, true)

  addEventListener('change', (event) => {
    const el = elementOf(event)
    if (!el || el.localName !== 'select') return
    if (el.multiple) return warn('multipla')
    const target = reachable(el)
    if (target) send({ type: 'selecionar', target, value: clean(el.selectedOptions[0] && el.selectedOptions[0].text) })
    else warn('elemento')
  }, true)

  addEventListener('keydown', (event) => {
    if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return
    if (!['Enter', 'Escape', 'ArrowDown', 'ArrowUp'].includes(event.key)) return
    const el = elementOf(event)
    if (!el) return
    const field = fieldOf(el)
    const press = () => send({ type: 'tecla', value: event.key, target: field && describe(field) })
    if (event.key === 'Escape') return press()
    if (event.key !== 'Enter') return void (el.closest(listLike) && press())
    // Em botão ou link, o Enter vira um clique, que é gravado como clique.
    if (!field) return void (el.closest('[role=menu],[role=listbox]') && !el.closest(interactive) && press())
    if (field.localName === 'input') {
      enterInField = true
      press()
    } else if (!event.shiftKey) {
      // Em texto longo o Enter é uma quebra de linha, a menos que a página o use para enviar.
      setTimeout(() => event.defaultPrevented && press())
    }
  }, true)
  addEventListener('keyup', () => { enterInField = false }, true)

  addEventListener('blur', (event) => {
    if (event.target === window) setTimeout(() => document.activeElement && document.activeElement.localName === 'iframe' && warn('quadro'))
  })
})()`

/** Roda com \`this\` igual ao elemento escolhido para verificação. Devolve um aviso quando ele não serve. */
export const PICK = `function () {
  ${HELPERS}
  ${DESCRIBE}
  const el = this.nodeType === 1 ? this : this.parentElement
  if (el.ownerDocument.defaultView !== top) return 'quadro'
  if (el.getRootNode() !== document) return 'sombra'
  const isField = /^(input|select|textarea)$/.test(el.localName)
  const selectors = selectorsOf(el)
  const text = isField ? '' : clean(el.innerText)
  return text || selectors.length ? { text, target: { label: nameOf(el), selectors } } : 'elemento'
}`
