/** Contexto separado do site: ele não enxerga a espera pelo clique nem pode imitar o aviso dela. */
export const CLICK_WORLD = 'sentinel-clique'
export const CLICK_BINDING = 'sentinelClick'

/** Elemento em que o clique vale: o ícone ou o texto dentro de um botão pertence ao botão. */
const OWNER = 'button, a[href], input, select, textarea, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=checkbox], [role=switch]'

/** Roda com `this` igual ao nó sob o cursor e devolve o elemento a que o menu se refere. */
export const TARGET_ELEMENT = `function () {
  const el = this.nodeType === 1 ? this : this.parentElement
  return el.closest(${JSON.stringify(OWNER)}) || el
}`

/** Nome para a pessoa reconhecer o elemento e, dentro de um quadro, a distância dele até o canto da página. */
export const ELEMENT_FRAME = `function () {
  const text = this.getAttribute('aria-label') || (this.type === 'password' ? '' : this.innerText) || this.getAttribute('placeholder') || this.getAttribute('title') || this.getAttribute('alt') || ''
  let x = 0, y = 0, view = this.ownerDocument.defaultView
  const framed = view !== view.top
  while (view && view !== view.top && view.frameElement) {
    const frame = view.frameElement
    const box = frame.getBoundingClientRect()
    x += box.x + frame.clientLeft
    y += box.y + frame.clientTop
    view = view.parent
  }
  return { name: text.trim().replace(/\\s+/g, ' ').slice(0, 60), framed, x, y }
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
