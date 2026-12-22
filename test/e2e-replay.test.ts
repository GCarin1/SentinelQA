import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import type { TestCase } from '../src/shared/steps'
import { TestApp } from './app'

process.env['SENTINELQA_CHROME'] ??= '/opt/pw-browsers/chromium'

const CNPJ = '11222333000181'
// O campo aparece duas vezes, como em sistemas com uma versão da tela para celular. Quem já entrou não vê o formulário.
const LOGIN = `<!doctype html><title>Acesso</title><div style="display:none"><input name="cpf-cnpj"></div>
<form onsubmit="event.preventDefault(); entrar()"><input name="cpf-cnpj" placeholder="CPF ou CNPJ"><input name="senha" type="password"><button>Entrar</button></form>
<script>async function entrar() {
  const corpo = [document.querySelectorAll('[name=cpf-cnpj]')[1].value, document.querySelector('[name=senha]').value]
  await fetch('/entrar', { method: 'POST', body: JSON.stringify(corpo) }); location.href = '/painel' }</script>`
const PANEL = `<!doctype html><title>Painel</title><h1>Notas emitidas</h1>
<div id="tab-${CNPJ}-1snuyvv" role="tab" aria-label="Acessar minhas notificações. 3 não lidas" style="width:200px;height:30px"></div>
<div role="tab" style="width:200px;height:30px" aria-label="Outra"></div>
<input name="busca" style="position:absolute;top:200px;left:0;width:100px;height:20px"><div id="capa" style="position:absolute;top:190px;left:0;width:200px;height:50px;background:#eee"></div>
<input name="busca" style="position:absolute;top:300px;left:0;width:100px;height:20px">
<ul style="position:absolute;top:400px"><li class="linha">A</li><li class="linha">B</li></ul><p id="oculto" hidden>Oculto</p>
<script>
  async function chamadas() {
    const parar = new AbortController()
    await fetch('/avisos', { method: 'POST', signal: parar.signal }); parar.abort()
    await fetch('/recusada', { method: 'POST' }).catch(() => {})
  }
</script>`

const sentinel = new TestApp('return {}')
let server: Server
let origin = ''
let ui: TestApp['ui']
const received: string[][] = []
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const inSite = <T>(code: string): Promise<T> =>
  sentinel.app.evaluate(({ webContents }, [script, host]) => webContents.getAllWebContents().find((wc) => wc.getURL().startsWith(host!))!.executeJavaScript(script!), [code, origin])
/** Digita e clica de verdade no site embutido. */
async function write(selector: string, text: string) {
  const at = await inSite<{ x: number; y: number }>(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(selector)})].at(-1).getBoundingClientRect(); return { x: Math.round(e.x + e.width / 2), y: Math.round(e.y + e.height / 2) } })()`)
  await sentinel.app.evaluate(
    ({ webContents }, [host, point, value]) => {
      const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith(host as string))!
      wc.focus()
      const press = { button: 'left', clickCount: 1, ...(point as { x: number; y: number }) } as const
      for (const type of ['mouseMove', 'mouseDown', 'mouseUp'] as const) wc.sendInputEvent({ type, ...press })
      for (const keyCode of value as string) wc.sendInputEvent({ type: 'char', keyCode })
    },
    [origin, at, text] as const,
  )
}
const edit = (id: number, steps: object[]) => api('saveTest', { id, feature: 'Painel', name: 'Passos', folder: '', tags: [], covers: [], steps, examples: null })
const run = async (steps: object[], session = 'atual') => {
  const { id } = await api<TestCase>('duplicateTest', 1)
  await edit(id, steps)
  await api('setSession', id, session)
  const { lastRun } = await api<TestCase>('runTest', id)
  await api('deleteTest', id)
  return lastRun!
}

beforeAll(async () => {
  server = createServer((request, response) => {
    const inside = /sessao=1/.test(request.headers.cookie ?? '')
    if (request.url === '/recusada') return void request.socket.destroy()
    if (request.url === '/avisos') return void response.writeHead(200, { 'Content-Type': 'text/plain' }).write('começo '.repeat(400))
    if (request.url === '/entrar') {
      let body = ''
      request.on('data', (chunk) => (body += chunk))
      request.on('end', () => (received.push(JSON.parse(body)), response.writeHead(200, { 'Set-Cookie': 'sessao=1; HttpOnly; Path=/' }).end()))
      return
    }
    if (request.url === '/login' && inside) return void response.writeHead(302, { Location: '/painel' }).end()
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(request.url === '/login' ? LOGIN : inside || request.url === '/publica' ? PANEL : '<title>Fora</title>Sessão expirada')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.closeAllConnections()
  server?.close()
}, 20_000)

it('o login gravado passa com a pessoa já dentro do sistema, e o login dela continua', async () => {
  await api('navigate', `${origin}/login`)
  await vi.waitFor(async () => expect(await inSite('document.title')).toBe('Acesso'))
  await ui.getByRole('button', { name: 'Gravar teste', exact: true }).click()
  await ui.locator('.record .steps li').first().waitFor()
  await write('[name=cpf-cnpj]', CNPJ)
  const typed = ui.locator('.record .steps li').nth(1)
  await vi.waitFor(async () => expect(await typed.innerText()).toContain('<CNPJ_DE_TESTE>'))
  await write('[name=senha]', 's3nh4')
  await write('button', '')
  await vi.waitFor(async () => expect(await inSite('document.title')).toBe('Painel'))
  const saved = await api<TestCase>('finishRecording', 'Acesso', 'Entrar com CNPJ')
  expect(saved.steps[1]).toMatchObject({ action: 'preencher', value: CNPJ })
  // Na tela, o documento aparece pelo nome, no Gherkin e no código.
  await ui.getByRole('button', { name: 'Testes', exact: true }).click()
  await sentinel.openItem('Entrar com CNPJ')
  await ui.locator('.steps').getByText('<CNPJ_DE_TESTE>').waitFor()
  await ui.getByRole('button', { name: 'Ver código' }).click()
  await vi.waitFor(async () => expect(await ui.locator('pre.code').innerText()).toContain('CNPJ_DE_TESTE'))
  expect(await ui.locator('main').innerText()).not.toContain(CNPJ)
  await ui.getByRole('button', { name: 'Navegador', exact: true }).click()

  for (const browser of ['embutido', 'chrome']) {
    received.length = 0
    await api('setSettings', { testBrowser: browser, testWindow: false })
    const { lastRun } = await api<TestCase>('runTest', saved.id)
    expect(lastRun, browser).toMatchObject({ ok: true, message: null })
    expect(received, browser).toEqual([[CNPJ, 's3nh4']])
  }
  await api('setSettings', { testBrowser: 'embutido' })
  // Na sessão de quem já entrou, o campo não existe: era essa a falha.
  expect((await run(saved.steps)).message).toContain('não foi encontrado em')
  // A página da pessoa ficou como estava, com o login dela.
  await vi.waitFor(async () => expect(await inSite('document.title')).toBe('Painel'))
  await inSite('location.reload()')
  await vi.waitFor(async () => expect(await inSite('document.body.innerText')).toContain('Notas emitidas'))
}, 40_000)

it('um campo repetido é preenchido onde dá para alcançar, e a falha diz por que o elemento não serviu', async () => {
  const open = { action: 'abrir', url: `${origin}/painel` }
  const target = (selector: string, label = 'Busca') => ({ label, selectors: [selector] })
  expect(await run([open, { action: 'preencher', target: target('input[name="busca"]'), value: 'nota' }])).toMatchObject({ ok: true })
  // Cada falha espera o prazo do passo, então as três rodam ao mesmo tempo, em um navegador externo.
  const ids: number[] = []
  for (const selector of ['.linha', '#oculto', '#nada']) {
    const { id } = await api<TestCase>('duplicateTest', 1)
    await edit(id, [{ action: 'abrir', url: `${origin}/publica` }, { action: 'clicar', target: target(selector, 'Linha') }])
    ids.push(id)
  }
  await api('setSettings', { testBrowser: 'chrome', testWindow: false, testParallel: 3 })
  await api('runTests', ids)
  await api('setSettings', { testBrowser: 'embutido' })
  const results = (await api<TestCase[]>('listTests')).filter(({ id }) => ids.includes(id)).sort((x, y) => x.id - y.id).map(({ lastRun }) => lastRun!)
  await api('deleteTests', ids)
  expect(results.map(({ message }) => message)).toEqual([
    'A página tem 2 elementos iguais a "Linha", e não dá para saber qual usar.',
    'O elemento "Linha" existe na página, mas está escondido.',
    `O elemento "Linha" não foi encontrado em ${new URL(origin).host}/publica.`,
  ])
}, 60_000)

it('o seletor gravado não usa partes geradas quando há outra forma', async () => {
  await api('navigate', `${origin}/painel`)
  await vi.waitFor(async () => expect(await inSite('document.title')).toBe('Painel'))
  await ui.getByRole('button', { name: 'Gravar teste', exact: true }).click()
  await ui.locator('.record .steps li').first().waitFor()
  await write('[aria-label^=Acessar]', '')
  await vi.waitFor(async () => expect(await ui.locator('.record .steps li').count()).toBe(2))
  const { id, steps } = await api<TestCase>('finishRecording', 'Painel', 'Notificações')
  const { selectors } = (steps[1] as { target: { selectors: string[] } }).target
  expect(selectors[0]).toBe('div[aria-label^="Acessar minhas notificações. "]')
  expect(selectors.join()).not.toMatch(/1snuyvv|nth-of-type/)
  await api('deleteTest', id)
})

it('uma resposta 200 abandonada pela página não é falha, e uma chamada recusada continua sendo', async () => {
  await inSite('chamadas()')
  const row = (path: string) => ui.locator('.network tr', { hasText: path })
  await row('/recusada').waitFor()
  await vi.waitFor(async () => expect(await row('/recusada').getAttribute('class')).toBe('failed'))
  await row('/avisos').getByText('Interrompida').waitFor()
  expect(await row('/avisos').getAttribute('class')).toBeNull()
  expect(await row('/avisos').innerText()).toContain('200')
  await row('/avisos').click()
  await ui.getByText('Não é uma falha.').waitFor()
  sentinel.shot('chamada-interrompida')
})
