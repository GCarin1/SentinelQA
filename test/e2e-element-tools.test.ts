import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { TestApp } from './app'

const PAGE = `<!doctype html><html lang="pt-BR"><title>Loja</title><body style="margin:0;font-family:Arial">
<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" style="position:absolute;left:600px;top:10px;width:20px;height:20px">
<div id="cartao" style="position:absolute;left:300px;top:40px;width:200px;height:100px;background:#fff">
  <input style="position:absolute;left:10px;top:60px"><p id="aviso" style="margin:10px;color:#777777;font-size:16px">Estoque baixo</p>
</div>
<div id="degrade" style="position:absolute;left:300px;top:160px;width:200px;height:40px;background:linear-gradient(red,blue)">Oferta</div>
<iframe id="quadro" style="position:absolute;left:560px;top:80px;width:220px;height:90px;border:0" srcdoc="<body style='margin:0'><div id=dentro style='width:200px;height:80px'><p style='margin:0'>Parceiro</p><img src='data:image/gif;base64,R0lGODlhAQABAAAAACw=' width=30 height=30></div>"></iframe>
<div style="position:absolute;left:560px;top:190px;width:200px;height:30px;background:#111"></div>
<div style="position:absolute;left:560px;top:190px;width:200px;height:30px;color:#eee;filter:opacity(.5)">Filtro</div>
<button id="comprar" style="position:absolute;left:40px;top:60px;width:120px;height:44px;border:2px solid #000;padding:4px 8px;color:#fff;background:#004080;font:700 16px Arial">Comprar</button>
<label style="position:absolute;left:40px;top:160px">Nome <input id="nome" style="width:100px"></label>
<select id="cor" aria-label="Cor" style="position:absolute;left:40px;top:220px;width:120px;height:30px"><option>Azul</option><option>Verde</option></select>
<p id="saida" style="position:absolute;left:40px;top:280px">Pronto</p>
<script>
  window.cliques = 0
  comprar.onclick = async () => {
    window.cliques++
    try {
      const resposta = await fetch('/api/pagar?token=segredo-url', { method: 'POST' })
      saida.textContent = resposta.ok ? 'Pago' : 'Falhou com ' + resposta.status
    } catch { saida.textContent = 'Sem conexão' }
  }
</script>`

const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
let server: Server
let origin = ''
const scale = 1
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const panel = () => ui.getByLabel('APIs do elemento', { exact: true })
const output = () => inSite('saida.textContent')

const inSite = <T>(code: string): Promise<T> =>
  sentinel.app.evaluate(({ webContents }, [script, base]) => webContents.getAllWebContents().find((wc) => wc.getURL().startsWith(base!))!.executeJavaScript(script!), [code, origin])

async function mouse(x: number, y: number, which: 'left' | 'right') {
  await sentinel.app.evaluate(
    ({ webContents }, [px, py, base, pressed]) => {
      const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith(base))!
      const at = { x: px, y: py, button: pressed, clickCount: 1 }
      wc.sendInputEvent({ type: 'mouseMove', x: px, y: py })
      wc.sendInputEvent({ type: 'mouseDown', ...at })
      wc.sendInputEvent({ type: 'mouseUp', ...at })
    },
    [Math.round(x * scale), Math.round(y * scale), origin, which] as const,
  )
}

/** Abre o menu no ponto da página e devolve os itens dele, sem os separadores. */
async function openMenu(x: number, y: number): Promise<{ label: string; enabled: boolean }[]> {
  await sentinel.app.evaluate(() => void ((globalThis as any).menu = null))
  await mouse(x, y, 'right')
  const read = () => sentinel.app.evaluate(() => (globalThis as any).menu?.items.filter((item: any) => item.type !== 'separator').map(({ label, enabled }: any) => ({ label, enabled })) ?? null)
  await expect.poll(read).not.toBeNull()
  return read()
}
const choose = (label: string) => sentinel.app.evaluate((_electron, wanted) => (globalThis as any).menu.items.find((item: any) => item.label === wanted).click(), label)

beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url?.startsWith('/api/')) response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}')
    else response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await sentinel.launch()
  ui = sentinel.ui
  // O menu é do sistema operacional: o teste guarda o que seria mostrado e escolhe o item por ele.
  await sentinel.app.evaluate(({ Menu }) => void (Menu.prototype.popup = function (this: any) { (globalThis as any).menu = this }))
  await ui.getByLabel('Endereço').fill(origin)
  await ui.getByLabel('Endereço').press('Enter')
  await ui.getByText('Loja').waitFor()
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  server?.close()
}, 20_000)

it('verifica a acessibilidade só do elemento, sem os problemas do resto da página', async () => {
  await openMenu(480, 130)
  await choose('Verificar acessibilidade')
  const audit = ui.locator('.accessibility')
  await audit.getByText('Só o elemento Estoque baixo').waitFor()
  const titles = await audit.locator('.issue').allInnerTexts()
  // O campo sem nome está dentro do cartão. A imagem sem descrição está fora.
  expect(titles).toHaveLength(2)
  await sentinel.uiShot('elemento-acessibilidade')
  await audit.locator('.issue summary').first().click()
  await audit.getByRole('button', { name: 'Mostrar na página' }).first().click()
  await audit.getByRole('button', { name: 'Relatar bug' }).first().click()
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
  await button('Descartar relato').click()
  await audit.getByRole('button', { name: 'Verificar a página inteira' }).click()
  await audit.getByText('Só o elemento').waitFor({ state: 'detached' })
  expect((await audit.locator('.issue').count())).toBeGreaterThan(2)
}, 20_000)

it('em um quadro da página, verifica e relata o elemento do quadro', async () => {
  await openMenu(570, 88)
  await choose('Verificar acessibilidade')
  const audit = ui.locator('.accessibility')
  await audit.getByText('Só o elemento').waitFor()
  await openMenu(575, 115)
  await choose('Verificar acessibilidade')
  await expect.poll(() => audit.locator('.issue').count()).toBe(1)
  await audit.locator('.issue summary').click()
  await audit.getByRole('button', { name: 'Relatar bug' }).click()
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
  expect(await ui.locator('.report .facts').innerText()).toContain('30 x 30 px')
  await button('Descartar relato').click()
}, 20_000)

it('mostra medidas, estilos e contraste, copia e relata com esses valores', async () => {
  await openMenu(100, 82)
  await choose('Ver medidas e estilos')
  const measures = ui.getByLabel('Medidas e estilos', { exact: true })
  await measures.waitFor()
  const text = await measures.innerText()
  for (const value of ['120 x 44 px', 'x 40, y 60', 'cima 4, direita 8, baixo 4, esquerda 8 px', 'Arial', '16 px, peso 700', '#ffffff', '#004080', 'atende ao mínimo de 4,5:1']) expect(text).toContain(value)
  sentinel.shot('elemento-medidas')
  await measures.getByRole('button', { name: 'Copiar' }).click()
  await ui.getByText('Medidas copiadas.').waitFor()
  expect(await sentinel.app.evaluate(({ clipboard }) => clipboard.readText())).toContain('Seletor: #comprar')

  await openMenu(400, 180)
  await choose('Ver medidas e estilos')
  await measures.getByText('Não calculado. O texto está sobre uma imagem ou um degradê.').waitFor()

  // Quando a cor de trás não é conhecida, o painel diz isso no lugar de um número errado.
  await openMenu(570, 200)
  await choose('Ver medidas e estilos')
  await measures.getByText('Não calculado. Um efeito visual', { exact: false }).waitFor()
  await openMenu(570, 88)
  await choose('Ver medidas e estilos')
  await measures.getByText('Não calculado. A cor atrás do texto não está definida na página.').waitFor()

  await openMenu(330, 60)
  await choose('Ver medidas e estilos')
  await measures.getByText('4,47:1, não atende ao mínimo de 4,5:1 (WCAG AA)').waitFor()
  await measures.getByRole('button', { name: 'Relatar bug' }).click()
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
  expect(await ui.getByLabel('Descrição').inputValue()).toContain('- Contraste: 4,47:1, não atende')
  await button('Descartar relato').click()
}, 20_000)

it('simula a falha escolhida no clique seguinte da pessoa e volta às respostas reais', async () => {
  await openMenu(100, 82)
  await choose('Simular falha na API que ele aciona')
  await panel().getByText('Primeiro é preciso saber quais APIs ele chama.', { exact: false }).waitFor()
  expect(await inSite('window.cliques')).toBe(0)
  await mouse(100, 82, 'left')
  await panel().getByLabel('Falha').waitFor()
  expect(await output()).toBe('Pago')
  await panel().getByLabel('Falha').selectOption({ label: 'Acesso negado (403)' })
  await panel().getByRole('button', { name: 'Simular a falha' }).click()
  await panel().getByText('Falha ligada nesta chamada.', { exact: false }).waitFor()
  await ui.getByRole('group', { name: 'Simulações ligadas' }).waitFor()
  sentinel.shot('elemento-falha')
  expect(await inSite('window.cliques')).toBe(1)
  await mouse(100, 82, 'left')
  await expect.poll(output).toBe('Falhou com 403')
  // Com a captura pronta, o menu não pede outro clique.
  await openMenu(100, 82)
  await choose('Simular falha na API que ele aciona')
  await panel().getByLabel('Falha').selectOption({ label: 'Sem resposta' })
  await panel().getByRole('button', { name: 'Simular a falha' }).click()
  await expect.poll(() => ui.getByRole('group', { name: 'Simulações ligadas' }).innerText()).toContain('falta de conexão')
  await mouse(100, 82, 'left')
  await expect.poll(output).toBe('Sem conexão')
  await panel().getByRole('button', { name: 'Desligar a falha' }).click()
  await ui.getByRole('group', { name: 'Simulações ligadas' }).waitFor({ state: 'detached' })
  await mouse(100, 82, 'left')
  await expect.poll(output).toBe('Pago')
  // Uma chamada nova da página não fecha as medidas nem tira a pessoa de onde ela está.
  await openMenu(100, 82)
  await choose('Ver medidas e estilos')
  const measures = ui.getByLabel('Medidas e estilos', { exact: true })
  await measures.waitFor()
  await inSite('comprar.onclick()')
  await new Promise((resolve) => setTimeout(resolve, 600))
  expect(await measures.count()).toBe(1)
  await measures.getByRole('button', { name: 'Fechar as medidas' }).click()
  await panel().getByRole('button', { name: 'Fechar' }).click()
}, 30_000)

it('cria um teste a partir do elemento, salva só na confirmação e o teste passa', async () => {
  const tests = () => ui.evaluate(() => (window as any).sentinel.listTests())
  const draft = ui.getByLabel('Novo teste', { exact: true })
  const steps = () => draft.locator('.step-editor ol').innerText()
  // Cada tipo de elemento traz a ação dele.
  await openMenu(130, 170)
  await choose('Criar teste a partir dele')
  await draft.waitFor()
  expect(await steps()).toContain('Preencher "Nome"')
  await draft.getByRole('button', { name: 'Descartar' }).click()
  await draft.getByRole('button', { name: 'Descartar teste' }).click()
  await openMenu(80, 235)
  await choose('Criar teste a partir dele')
  await draft.getByLabel('Selecionar em "Cor"').waitFor()
  expect(await draft.getByLabel('Selecionar em "Cor"').inputValue()).toBe('Verde')
  await draft.getByRole('button', { name: 'Descartar' }).click()
  await draft.getByRole('button', { name: 'Descartar teste' }).click()

  const clicks = await inSite('window.cliques')
  await openMenu(100, 82)
  await choose('Criar teste a partir dele')
  await draft.waitFor()
  expect(await steps()).toContain('vejo o elemento "Comprar"')
  expect(await steps()).toContain('clico em "Comprar"')
  // Um item do menu não pode trocar o teste aberto por outro.
  const items = await openMenu(100, 82)
  expect(items.find(({ label }) => label === 'Criar teste a partir dele')!.enabled).toBe(false)
  await draft.getByRole('button', { name: 'Acrescentar' }).first().click()
  await draft.getByLabel('Texto que aparece').fill('Pago')
  // A edição continua no lugar depois de trocar de página.
  await ui.locator('.sidebar .nav', { hasText: /^\s*Testes(?! manuais)/ }).click()
  await ui.locator('.sidebar .nav', { hasText: 'Navegador' }).click()
  expect(await draft.getByLabel('Texto que aparece').inputValue()).toBe('Pago')
  await ui.waitForTimeout(400)
  sentinel.shot('elemento-teste')
  expect(await draft.getByRole('button', { name: 'Salvar teste' }).isDisabled()).toBe(true)
  expect(await tests()).toHaveLength(0)
  expect(await inSite('window.cliques')).toBe(clicks)
  await draft.getByLabel('Funcionalidade').fill('Compra')
  await draft.getByLabel('Cenário').fill('Paga o pedido')
  await draft.getByRole('button', { name: 'Salvar teste' }).click()
  await ui.getByRole('heading', { name: 'Paga o pedido' }).waitFor()
  expect(await tests()).toHaveLength(1)
  const { lastRun } = await ui.evaluate(() => (window as any).sentinel.runTest(1))
  expect(lastRun).toMatchObject({ ok: true })
  expect(sentinel.errors).toEqual([])
}, 40_000)
