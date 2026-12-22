/** Contexto separado do site: ele não enxerga a espera pelo clique nem pode imitar o aviso dela. */
export const CLICK_WORLD = 'sentinel-clique'
export const CLICK_BINDING = 'sentinelClick'

/** Elemento em que o clique vale: o ícone ou o texto dentro de um botão pertence ao botão. */
const OWNER = 'button, a[href], input, select, textarea, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=checkbox], [role=switch]'

/** Roda com `this` igual ao nó sob o cursor e devolve o elemento a que o menu se refere. */
export const TARGET_ELEMENT = `function () {
  const el = this.nodeType === 1 ? this : this.parentElement
  // O conteúdo colocado em um componente pertence ao botão que o mostra, mesmo do outro lado da borda.
  for (let node = el; node; node = node.assignedSlot || node.parentElement || (node.parentNode && node.parentNode.host)) if (node.matches(${JSON.stringify(OWNER)})) return node
  return el
}`

/** Nome para a pessoa reconhecer o elemento e se ele está em um quadro da página. */
export const ELEMENT_FRAME = `function () {
  const text = this.getAttribute('aria-label') || (this.type === 'password' ? '' : this.innerText) || this.getAttribute('placeholder') || this.getAttribute('title') || this.getAttribute('alt') || ''
  const view = this.ownerDocument.defaultView
  return { name: text.trim().replace(/\\s+/g, ' ').slice(0, 60), framed: view !== view.top }
}`

/**
 * Avisa quando a pessoa clica no elemento. Conta desde que o botão do mouse desceu, porque há telas que já chamam a API aí.
 * Um clique criado por código não vale. Se a página trocou o elemento por outro igual, vale o que está no lugar.
 */
export const WAIT_CLICK = `function (selector) {
  const el = this
  const mine = (event) => event.isTrusted && event.composedPath().some((node) => node === el || (!el.isConnected && node.matches && node.matches(selector)))
  let down = 0
  const onDown = (event) => { down = mine(event) ? Date.now() : 0 }
  const onClick = (event) => {
    if (!mine(event)) return
    stop()
    ${CLICK_BINDING}(JSON.stringify({ from: down || Date.now(), at: Date.now() }))
  }
  const stop = () => {
    removeEventListener('pointerdown', onDown, true)
    removeEventListener('click', onClick, true)
  }
  if (globalThis.sentinelStop) globalThis.sentinelStop()
  globalThis.sentinelStop = stop
  addEventListener('pointerdown', onDown, true)
  addEventListener('click', onClick, true)
}`

/** Roda com `this` igual ao elemento. Lê medidas, a fonte do primeiro texto visível e o que está pintado atrás dele. */
export const MEASURE_ELEMENT = `function () {
  const el = this
  const view = el.ownerDocument.defaultView
  const round = (value) => Math.round(value * 100) / 100
  const rgba = (value) => {
    const plain = /^rgba?\\(([\\d.]+), ([\\d.]+), ([\\d.]+)(?:, ([\\d.]+))?\\)$/.exec(value)
    if (plain) return [+plain[1], +plain[2], +plain[3], plain[4] === undefined ? 1 : +plain[4]]
    // Os outros formatos, como oklch, são convertidos pelo próprio navegador.
    const pen = new OffscreenCanvas(1, 1).getContext('2d')
    pen.fillStyle = value
    pen.fillRect(0, 0, 1, 1)
    const data = pen.getImageData(0, 0, 1, 1).data
    return [data[0], data[1], data[2], data[3] / 255]
  }
  const css = view.getComputedStyle(el)
  const sides = (name, end) => ['Top', 'Right', 'Bottom', 'Left'].map((side) => round(parseFloat(css[name + side + end]) || 0))
  const box = el.getBoundingClientRect()

  const doc = el.ownerDocument
  const at = (area) => doc.elementsFromPoint(area.left + area.width / 2, area.top + area.height / 2)
  /** Primeiro texto do elemento, de preferência um que esteja à vista, com quem o pinta. */
  const findText = () => {
    if (/^(input|textarea|select)$/.test(el.localName)) {
      const typed = el.localName === 'select' ? el.selectedOptions[0] && el.selectedOptions[0].text : el.value
      return typed && !/^(checkbox|radio|range|color|file|image)$/.test(el.type) ? { owner: el, area: box } : null
    }
    let first = null
    const walker = doc.createTreeWalker(el, 4)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.data.trim() || !node.parentElement.checkVisibility({ visibilityProperty: true })) continue
      const range = doc.createRange()
      range.selectNodeContents(node)
      const area = range.getClientRects()[0]
      if (!area || !area.width || !area.height) continue
      const text = { owner: node.parentElement, area }
      if (at(area).includes(text.owner)) return text
      first = first || text
    }
    return first
  }
  const found = findText()
  let text = null
  if (found) {
    const { owner, area } = found
    const parents = []
    for (let node = owner; node; node = node.parentElement || (node.getRootNode().host || null)) parents.push(node)
    const style = (node, pseudo) => view.getComputedStyle(node, pseudo)
    const hasEffect = (css) => css.filter !== 'none' || css.mixBlendMode !== 'normal' || css.maskImage !== 'none' || (css.backdropFilter || 'none') !== 'none' || css.backgroundClip === 'text'
    // Quem está pintado atrás pode não ser um pai: um bloco posicionado por cima de outro.
    const stack = at(area)
    const from = stack.indexOf(owner)
    const behind = stack.slice(from)
    const layers = []
    // O que um pai faz com a transparência ou com as cores vale também para o texto dentro dele.
    if (parents.some((node) => style(node).opacity !== '1')) layers.push('transparente')
    if (parents.some((node) => hasEffect(style(node)))) layers.push('efeito')
    if (from < 0) layers.push('fora')
    // Um bloco que ignora o ponteiro não aparece na pilha, mas pode estar pintado ali.
    const x = area.left + area.width / 2
    const y = area.top + area.height / 2
    for (const node of doc.querySelectorAll('body *')) {
      if (stack.includes(node) || node.contains(owner) || owner.contains(node)) continue
      const { left, top, right, bottom } = node.getBoundingClientRect()
      if (x < left || x > right || y < top || y > bottom) continue
      const css = style(node)
      if (css.pointerEvents === 'none' && css.visibility === 'visible' && (css.backgroundImage !== 'none' || rgba(css.backgroundColor)[3] > 0)) { layers.push('desconhecido'); break }
    }
    let solid = false
    for (const node of behind) {
      const css = style(node)
      // Um fundo feito com ::before ou ::after pode cobrir só uma parte.
      const painted = ['::before', '::after'].some((pseudo) => {
        const own = style(node, pseudo)
        return own.content !== 'none' && own.content !== 'normal' && own.position === 'absolute' && (own.backgroundImage !== 'none' || rgba(own.backgroundColor)[3] > 0)
      })
      if (painted) layers.push('desconhecido')
      if (css.backgroundImage !== 'none' || /^(img|video|canvas|svg|iframe|picture|object|embed)$/.test(node.localName)) { layers.push('imagem'); break }
      if (css.opacity !== '1' && !parents.includes(node)) layers.push('transparente')
      if (hasEffect(css) && !parents.includes(node)) layers.push('efeito')
      layers.push(rgba(css.backgroundColor))
      if (layers.at(-1)[3] === 1) { solid = true; break }
    }
    // Sem fundo definido, a página é branca, a não ser em um quadro ou em um tema escuro do navegador.
    const scheme = style(doc.documentElement).colorScheme
    const themed = (scheme !== 'normal' && scheme !== 'light') || doc.querySelector('meta[name=color-scheme]')
    if (!solid && (view.parent !== view || themed)) layers.push('desconhecido')
    const font = view.getComputedStyle(owner)
    // O preenchimento do texto, quando definido, cobre a cor.
    text = { color: rgba(font.webkitTextFillColor), family: font.fontFamily, size: round(parseFloat(font.fontSize)), weight: Number(font.fontWeight), line: font.lineHeight === 'normal' ? 'normal' : round(parseFloat(font.lineHeight)) + ' px', layers }
  }
  return {
    box: { x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height) },
    margin: sides('margin', ''), border: sides('border', 'Width'), padding: sides('padding', ''),
    background: rgba(css.backgroundColor), text,
  }
}`

/** O que a pessoa faria com o elemento: clicar, preencher ou selecionar. Vazio quando ele só aparece. */
export const ELEMENT_ACTION = `function () {
  const name = this.localName
  if (name === 'select') {
    const other = [...this.options].find((option) => !option.selected && !option.disabled && option.value && option.text.trim())
    return { action: this.multiple ? '' : 'selecionar', value: ((other || this.selectedOptions[0] || {}).text || '').trim().replace(/\\s+/g, ' ') }
  }
  const press = /^(checkbox|radio|submit|button|image|reset)$/.test(this.type)
  if (/^(range|color|file)$/.test(this.type)) return { action: '', value: '' }
  if (name === 'textarea' || this.isContentEditable || (name === 'input' && !press)) return { action: 'preencher', value: '', secret: this.type === 'password' || /password/.test(this.autocomplete || '') }
  const role = /^(button|link|tab|menuitem|checkbox|radio|switch|option)$/.test(this.getAttribute('role') || '')
  return { action: name === 'button' || name === 'summary' || name === 'input' || (name === 'a' && this.hasAttribute('href')) || role ? 'clicar' : '', value: '' }
}`
