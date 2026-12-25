import { DESCRIBE, HELPERS } from './driver-scripts'

/** Função que a página chama a cada ação. Só existe no contexto isolado, fora do alcance do site. */
export const BINDING = 'sentinelRecord'

/** Contexto isolado em que a gravação roda. */
export const RECORDER_WORLD = 'sentinel-gravacao'

/** Roda em cada página aberta durante a gravação, em um contexto separado do código do site. */
export const RECORDER = `(() => {
  if (window !== top || window.__sentinelRecorder) return
  window.__sentinelRecorder = true
  ${HELPERS}
  ${DESCRIBE}
  const send = (event) => {
    if (event.type === 'clicar') opener = event.target
    if (typeof ${BINDING} === 'function') ${BINDING}(JSON.stringify(event))
  }
  const warn = (reason) => send({ type: 'aviso', reason })
  const interactive = 'a[href],button,input,summary,' +
    ['button','link','checkbox','radio','tab','menuitem','option','switch'].map((r) => '[role=' + r + ']').join(',')
  const listLike = '[role=combobox],[aria-autocomplete],[aria-haspopup],[role=menu],[role=listbox],[role=menuitem],[role=option]'
  const known = new WeakMap()
  const secrets = new WeakSet()
  let enterInField = false
  let moved = false
  /** Último clique gravado, que pode ter aberto a escolha de arquivo. */
  let opener = null
  let labelled = null

  /** O elemento real da ação, ou null quando não dá para gravar. */
  const elementOf = (event) => {
    const el = event.composedPath()[0]
    if (!event.isTrusted || !el || el.nodeType !== 1) return null
    listenInside(event)
    return el
  }
  /** A escolha em uma lista e a troca de campo não saem do componente: cada um em uso ganha a própria escuta. */
  const listened = new WeakSet()
  const listenInside = (event) => {
    for (const root of event.composedPath()) {
      if (root.nodeType !== 11 || listened.has(root)) continue
      listened.add(root)
      root.addEventListener('focusin', onFocus, true)
      root.addEventListener('change', onChange, true)
    }
  }
  /** Um componente fechado esconde de nós o que tem dentro: o que chega é ele mesmo. */
  const isClosed = (el) => el.localName.includes('-') && !el.shadowRoot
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
    for (let node = el; node && node !== document.body; node = around(node)) {
      const selectors = selectorsOf(node)
      if (selectors.length) return { label: nameOf(node), selectors }
    }
    return null
  }

  const onFocus = (event) => {
    const el = elementOf(event)
    const field = el && fieldOf(el)
    if (!field) return
    known.delete(field)
    describe(field)
    // Continua sendo senha mesmo que a página ofereça "mostrar senha".
    if (field.type === 'password' || /password/.test(field.autocomplete || '')) secrets.add(field)
  }
  addEventListener('focusin', onFocus, true)

  addEventListener('click', (event) => {
    const el = elementOf(event)
    if (!el) return
    // Enter em um campo faz o navegador "clicar" no botão do formulário. A tecla já foi gravada.
    if (enterInField && event.detail === 0) return
    // Quem arrasta não clicou, mesmo que o navegador diga que sim ao soltar.
    if (moved && event.detail > 0) return
    if (labelled === el) { labelled = null; return }
    labelled = null
    const action = nearest(el, interactive)
    const label = nearest(el, 'label')
    if (label && label.control && label.control !== el && !(action && inside(label, action, around))) {
      // O navegador repete o clique no campo do rótulo. Vale um dos dois: o do campo, se ele estiver à vista.
      if (visible(label.control)) return
      labelled = label.control
      const target = reachable(label)
      return void (target ? send({ type: 'clicar', target }) : warn('elemento'))
    }
    const field = fieldOf(el)
    if (field) {
      // O valor do controle deslizante já foi gravado. Um clique no centro dele o mudaria.
      if (field.type === 'range') return
      const target = describe(field)
      return void (target ? send({ type: 'clicar', target }) : warn('elemento'))
    }
    if (nearest(el, 'select')) return
    if (el.localName === 'input' && el.type === 'file') return
    if (!action) {
      // Um clique no vazio não faz nada, e repeti-lo no centro do bloco poderia acertar outra coisa.
      if (el === document.body || el === document.documentElement) return
      if (el.children.length && getComputedStyle(el).cursor !== 'pointer') return
    }
    const target = reachable(action || el)
    if (!target) return warn('elemento')
    const hover = hoverOf(el)
    if (hover && hover.target) send({ type: 'passar-mouse', target: hover.target })
    send({ type: 'clicar', target })
    if (!action && isClosed(el) && !el.children.length && !clean(el.textContent)) warn('fechado')
    else if (hover && !hover.target) warn('mouse')
  }, true)

  /** O elemento sobre o qual o mouse precisa estar para a página mostrar este. O alvo é nulo quando ele não dá para achar de novo. */
  const hoverOf = (el) => {
    const find = (rules) => {
      for (const rule of rules) {
        const inner = rule.cssRules && rule.cssRules.length ? find(rule.cssRules) : null
        if (inner) return inner
        const text = rule.selectorText
        if (!text || !text.includes(':hover')) continue
        const { display, visibility, opacity } = rule.style
        if (!(display && display !== 'none') && visibility !== 'visible' && !(Number(opacity) > 0)) continue
        for (const part of text.split(',')) {
          const until = /^.*:hover[^\\s>+~]*(?=[\\s>+~])/.exec(part)
          try {
            const shown = until && el.closest(part)
            if (!shown) continue
            for (let node = shown; node; node = node.parentElement) {
              for (let item = node; item; item = item.previousElementSibling) if (item !== shown && item.matches(until[0])) return { owner: item, shown }
            }
          } catch {}
        }
      }
      return null
    }
    for (const sheet of document.styleSheets) {
      let found = null
      // A folha de outro endereço não pode ser lida.
      try { found = find(sheet.cssRules) } catch {}
      if (!found) continue
      const { owner, shown } = found
      // O item que a pessoa vê diz mais que o bloco em volta, que inclui o menu aberto.
      const own = [...owner.querySelectorAll('*')].filter((node) => !node.contains(shown) && !shown.contains(node) && visible(node))
      for (const node of [...own, owner]) {
        const selectors = selectorsOf(node)
        if (selectors.length) return { target: { label: nameOf(node), selectors } }
      }
      return { target: null }
    }
    return null
  }

  addEventListener('dblclick', (event) => {
    const el = elementOf(event)
    // Em um campo ou em um texto, o duplo clique só seleciona a palavra.
    if (el && !fieldOf(el) && (nearest(el, interactive) || getComputedStyle(el).cursor === 'pointer' || String(getSelection()).trim() === '')) {
      const target = reachable(nearest(el, interactive) || el)
      if (target) send({ type: 'duplo-clique', target })
      else warn('elemento')
    }
  }, true)

  /** Grava o arrasto, se ele termina em outro elemento. Dentro do próprio bloco, o centro dele não diria o lugar. */
  const dropped = (from, event) => {
    const over = document.elementsFromPoint(event.clientX, event.clientY).find((node) => !from.el.contains(node))
    const to = over && over !== document.body && over !== document.documentElement && !over.contains(from.el) ? reachable(over) : null
    if (!from.target || !to) return warn('arrasto')
    send({ type: 'arrastar', target: from.target, to })
  }
  // No arrasto nativo o navegador não avisa que o botão foi solto: quem conta é o drop.
  let native = null
  addEventListener('dragstart', (event) => {
    const el = elementOf(event)
    native = el && { el, target: reachable(el) }
    pressed = null
  }, true)
  addEventListener('drop', (event) => {
    if (native && event.isTrusted) dropped(native, event)
    native = null
  }, true)
  addEventListener('dragend', () => {
    if (native) warn('arrasto')
    native = null
  }, true)
  let pressed = null
  addEventListener('pointerdown', (event) => {
    const el = event.button === 0 && elementOf(event)
    moved = false
    // O nome é lido antes, porque a página costuma mudar o que está sendo arrastado.
    pressed = el ? { el, target: fieldOf(el) ? null : reachable(nearest(el, '[draggable=true]') || el), x: event.clientX, y: event.clientY } : null
  }, true)
  addEventListener('pointerup', (event) => {
    const from = pressed
    pressed = null
    if (!from || Math.hypot(event.clientX - from.x, event.clientY - from.y) < 12) return
    const { el } = from
    if (fieldOf(el)) return
    // Selecionar um texto com o mouse não é uma ação no site.
    if (String(getSelection()).trim() && inside(el, event.composedPath()[0], around)) return
    moved = true
    dropped(from, event)
  }, true)

  addEventListener('input', (event) => {
    const el = elementOf(event)
    const field = el && fieldOf(el)
    if (el && !field && isClosed(el)) return warn('sombra')
    if (!field) return
    const target = describe(field)
    if (!target) return warn('elemento')
    if (field.type === 'password') secrets.add(field)
    send({ type: 'preencher', target, value: field.isContentEditable ? shown(field) : field.value, secret: secrets.has(field) })
  }, true)

  const onChange = (event) => {
    const el = elementOf(event)
    if (!el) return
    if (el.localName === 'input' && el.type === 'file') {
      const [file] = el.files
      if (!file) return
      // O campo costuma ficar escondido: quem a pessoa vê, e o teste acha, é o botão que o abriu.
      const target = (visible(el) && reachable(el)) || opener
      if (!target) return warn('elemento')
      send({ type: 'enviar-arquivo', target, opener, name: file.name, size: Math.ceil(file.size / 1024) })
      return warn(el.files.length > 1 ? 'arquivo' : 'gerado')
    }
    if (el.localName !== 'select') return
    if (el.multiple) return warn('multipla')
    const target = reachable(el)
    if (target) send({ type: 'selecionar', target, value: clean(el.selectedOptions[0] && el.selectedOptions[0].text) })
    else warn('elemento')
  }
  addEventListener('change', onChange, true)

  addEventListener('keydown', (event) => {
    if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return
    const other = ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Delete', 'Backspace'].includes(event.key)
    if (!other && !['Enter', 'Escape', 'ArrowDown', 'ArrowUp'].includes(event.key)) return
    const el = elementOf(event)
    if (!el) return
    const field = fieldOf(el)
    // Em um componente da página, estas teclas mudam algo que o teste não vai repetir.
    if (other) return void (!field && (el.hasAttribute('role') || !/^(input|select|button|a|summary)$/.test(el.localName)) && nearest(el, '[tabindex],[role]') && warn('tecla'))
    const press = () => send({ type: 'tecla', value: event.key, target: field && describe(field) })
    if (event.key === 'Escape') return press()
    if (event.key !== 'Enter') return void (nearest(el, listLike) && press())
    // Em botão ou link, o Enter vira um clique, que é gravado como clique.
    if (!field) return void (nearest(el, '[role=menu],[role=listbox]') && !nearest(el, interactive) && press())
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
    if (event.target === window) setTimeout(() => {
      let active = document.activeElement
      while (active && active.shadowRoot && active.shadowRoot.activeElement) active = active.shadowRoot.activeElement
      if (active && active.localName === 'iframe') warn('quadro')
    })
  })
})()`

/** Roda com \`this\` igual ao elemento escolhido para verificação. Devolve um aviso quando ele não serve. */
export const PICK = `function () {
  ${HELPERS}
  ${DESCRIBE}
  const el = this.nodeType === 1 ? this : this.parentElement
  if (el.ownerDocument.defaultView !== top) return 'quadro'
  // Em um componente fechado, a busca não entra.
  for (let root = el.getRootNode(); root !== document; root = root.host.getRootNode()) if (root.host.shadowRoot !== root) return 'sombra'
  const isField = /^(input|select|textarea)$/.test(el.localName)
  const selectors = selectorsOf(el)
  const text = isField ? '' : clean(shown(el))
  return text || selectors.length ? { text, target: { label: nameOf(el), selectors } } : 'elemento'
}`
