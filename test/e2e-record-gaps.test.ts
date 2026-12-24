import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'

/** Cada cenário mostra em #saida o estado final. */
const PAGES: Record<string, string> = {
  faixa: `<label>Quantidade <input id="a" type="range" min="0" max="10" value="0" oninput="saida.textContent='Qtd '+this.value"></label>`,
  menu: `<style>.m ul{display:none}.m:hover ul{display:block}</style><div class="m" id="m"><b>Conta</b><ul><li><a href="#s" id="a" onclick="saida.textContent='Saiu'">Sair</a></li></ul></div>`,
  arrastar: `<div id="a" style="width:80px;height:40px;background:#ccc" onmousedown="d=1">Cartão</div><div id="b" style="width:200px;height:80px;border:1px solid" onmouseup="if(d)saida.textContent='Movido'">Feito</div><script>let d=0</script>`,
  duplo: `<div id="a" tabindex="0" ondblclick="saida.textContent='Editando'">Pedido 1</div>`,
  teclas: `<button id="a" role="tab" onkeydown="if(event.key==='ArrowRight'||event.key==='Delete')saida.textContent='Tecla '+event.key">Aba 1</button>`,
}
const page = (name: string) => `<!doctype html><title>${name}</title><h1>${name}</h1>${PAGES[name] ?? ''}<p id="saida">vazio</p>`
const sentinel = new TestApp('return {}')
let server: Server
let port: number
let ui: TestApp['ui']
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const inSite = <T>(code: string): Promise<T> => sentinel.app.evaluate(({ webContents }, [script, end]) => webContents.getAllWebContents().find((wc) => wc.getURL().startsWith('http') && new URL(wc.getURL()).port === end)!.executeJavaScript(script!), [code, String(port)])
const input = (...events: object[]) => sentinel.app.evaluate(({ webContents }, [list, end]) => {
  const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith('http') && new URL(item.getURL()).port === end)!
  wc.focus(); for (const event of list) wc.sendInputEvent(event as never)
}, [events, String(port)] as const)
const pos = (s: string) => inSite<{ x: number; y: number; w: number }>(`(()=>{const r=document.querySelector(${JSON.stringify(s)}).getBoundingClientRect();return{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),w:r.width}})()`)
async function click(s: string, dx = 0, count = 1) {
  const p = await pos(s); const at = { x: p.x + Math.round(dx), y: p.y }
  await input({ type: 'mouseMove', ...at })
  for (let c = 1; c <= count; c++) await input({ type: 'mouseDown', button: 'left', clickCount: c, ...at }, { type: 'mouseUp', button: 'left', clickCount: c, ...at })
}
const key = (k: string) => input({ type: 'keyDown', keyCode: k }, ...(k === 'Enter' ? [{ type: 'char', keyCode: '\r' }] : []), { type: 'keyUp', keyCode: k })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

beforeAll(async () => {
  server = createServer((q, r) => r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page(q.url!.slice(1))))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  port = (server.address() as AddressInfo).port
  await sentinel.launch(); ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => { await sentinel.app?.close().catch(() => {}); server.closeAllConnections(); server.close() }, 20_000)

const acts: Record<string, () => Promise<unknown>> = {
  faixa: async () => click('#a', (await pos('#a')).w * 0.3),
  menu: async () => { const p = await pos('#m'); await input({ type: 'mouseMove', x: p.x > 300 ? 30 : p.x, y: p.y }); await wait(300); await click('#a') },
  arrastar: async () => { const [a, b] = [await pos('#a'), await pos('#b')]; await input({ type: 'mouseMove', x: a.x, y: a.y }, { type: 'mouseDown', button: 'left', clickCount: 1, x: a.x, y: a.y }, { type: 'mouseMove', x: b.x, y: b.y, modifiers: ['leftButtonDown'] }, { type: 'mouseUp', button: 'left', clickCount: 1, x: b.x, y: b.y }) },
  duplo: () => click('#a', 0, 2),
  teclas: async () => { await click('#a'); await key('Right'); await key('Delete') },
}
/** Grava a ação em uma página e devolve o que ficou na gravação. */
async function record(name: string): Promise<{ lines: string[]; warning: string | null; state: string }> {
  await api('discardRecording').catch(() => {})
  await ui.getByRole('button', { name: 'Navegador', exact: true }).click()
  await ui.getByLabel('Endereço').fill(`http://127.0.0.1:${port}/${name}`)
  await ui.getByLabel('Endereço').press('Enter')
  await vi.waitFor(async () => expect(await inSite('document.title')).toBe(name), 5000)
  await ui.getByRole('button', { name: 'Gravar teste', exact: true }).click()
  await ui.locator('.record').waitFor()
  await acts[name]!()
  await wait(500)
  const now = await ui.evaluate(() => new Promise<any>((resolve) => { const off = (window as any).sentinel.on('recording', (value: any) => { resolve(value); setTimeout(() => off?.()) }) }))
  return { lines: now.lines.slice(1), warning: now.warning, state: await inSite('saida.textContent') }
}

it('o controle deslizante grava o valor, sem um clique que o mude, e o teste repete', async () => {
  const { lines, state } = await record('faixa')
  expect(lines).toHaveLength(1)
  expect(lines[0]).toContain('preencho')
  const test = await api<any>('finishRecording', 'Loja', 'Faixa')
  const saved = await api<any>('saveTest', { id: test.id, feature: 'Loja', name: 'Faixa', folder: '', tags: [], covers: [], examples: null, steps: [...test.steps, { action: 'ver-texto', value: state }] })
  expect((await api<any>('runTest', saved.id)).lastRun).toMatchObject({ ok: true })
}, 60_000)

it.each([
  ['arrastar', 'Arrastar com o mouse'],
  ['duplo', 'duplo clique'],
  ['menu', 'só aparece com o mouse em cima'],
  ['teclas', 'Essa tecla não é gravada'],
])('avisa quando a ação não é gravada: %s', async (name, text) => expect((await record(name)).warning).toContain(text), 30_000)
