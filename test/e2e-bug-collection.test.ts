import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import type { Bug } from '../src/shared/types'
import { TestApp } from './app'

vi.setConfig({ testTimeout: 90_000 })
const sentinel = new TestApp(`return { title: 'x', description: 'y', severity: 'media' }`)
let ui: TestApp['ui']
let origin = ''
const server = createServer((request, response) => {
  if (request.url!.startsWith('/api')) return void response.writeHead(500).end('{}')
  const box = (id: string, top: number, color: string) => `<button id="${id}" onclick="cliques++" style="position:absolute;left:40px;top:${top}px;width:220px;height:60px;background:${color}">${id}</button>`
  response.setHeader('content-type', 'text/html; charset=utf-8').end(`<!doctype html><title>Loja</title><script>var cliques = 0; fetch('/api/cupom')</script>${box('total', 40, '#dde')}${box('cupom', 140, '#ede')}${box('frete', 240, '#eed')}`)
})
const api = <T>(name: string, ...args: unknown[]): Promise<T> => ui.evaluate(([method, values]) => (window as any).sentinel[method as string](...(values as unknown[])), [name, args] as const)
const nav = (name: string) => ui.getByRole('group', { name: 'Testar' }).getByRole('button', { name }).click()
const button = (name: string | RegExp) => ui.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name })
const shot = async (name: string) => void (process.env['SHOTS_DIR'] && (await ui.waitForTimeout(400), await ui.screenshot({ path: join(process.env['SHOTS_DIR'], `${name}.png`) }), sentinel.shot(`${name}-tela`)))
const bugs = () => api<Bug[]>('listBugs')
const list = () => ui.getByRole('complementary', { name: 'Lista de bugs' })
const inSite = <T>(code: string) => sentinel.app.evaluate(({ webContents }, [url, script]) => webContents.getAllWebContents().find((wc) => wc.getURL().startsWith(url!))!.executeJavaScript(script!), [origin, code]) as Promise<T>
/** Um clique de verdade no meio do elemento. */
const clickSite = async (id: string) => {
  await sentinel.app.evaluate(
    async ({ webContents }, [url, selector]) => {
      const wc = webContents.getAllWebContents().find((item) => item.getURL().startsWith(url!))!
      const { x, y } = await wc.executeJavaScript(`(() => { const box = document.querySelector('${selector}').getBoundingClientRect(); return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) } })()`)
      wc.sendInputEvent({ type: 'mouseMove', x, y })
      wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
      wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
    },
    [origin, `#${id}`],
  )
}
const markThree = async () => {
  for (const [index, id] of ['total', 'cupom', 'frete'].entries()) {
    await clickSite(id)
    await list().getByRole('listitem').nth(index).waitFor()
  }
}
const reportElement = async (id: string) => {
  await button('Relatar elemento').click()
  await button('Clique no elemento').waitFor()
  await clickSite(id)
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
}

const start = async () => {
  await sentinel.launch()
  ui = sentinel.ui
  await api('navigate', `${origin}/carrinho`)
}
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await start()
}, 60_000)
afterAll(async () => {
  await sentinel.app.close()
  server.closeAllConnections()
  server.close()
})

it('marca três elementos seguidos, sem acionar o site, e cria três bugs', async () => {
  await button('Marcar vários').click()
  await list().getByText('Clique em cada elemento com defeito.').waitFor()
  await clickSite('total')
  await list().getByRole('listitem').waitFor()
  await clickSite('cupom')
  await list().getByRole('listitem').nth(1).waitFor()
  // Mudar de página não desliga a marcação.
  await api('navigate', `${origin}/pedido`)
  await clickSite('frete')
  await list().getByRole('listitem').nth(2).waitFor()
  expect(await inSite('window.cliques')).toBe(0)
  await shot('lista-marcando')
  await list().getByRole('button', { name: 'Criar 3 bugs' }).click()
  await ui.getByText('3 bugs salvos.').waitFor()
  const saved = await bugs()
  expect(saved.map(({ evidence }) => evidence.element!.selector).sort()).toEqual(['#cupom', '#frete', '#total'])
  const crops = await Promise.all(saved.map(({ id }) => api<string>('bugImage', id, 'elemento.png')))
  expect(new Set(crops).size).toBe(3)
  // Desligada a marcação, o site volta a receber os cliques.
  await clickSite('total')
  await vi.waitFor(async () => expect(await inSite('window.cliques')).toBe(1))
  await api('navigate', `${origin}/carrinho`)
})

it('a lista volta depois de reabrir o aplicativo e vira um bug só', async () => {
  await button('Marcar vários').click()
  await markThree()
  await list().getByRole('button', { name: /^Editar o item 2/ }).click()
  await ui.getByLabel('Título').fill('Cupom fora do lugar')
  await ui.getByLabel('Descrição').fill('Deveria ficar ao lado do total')
  await button('Voltar à lista').click()
  await ui.getByRole('alertdialog').getByRole('button', { name: 'Continuar escrevendo' }).click()
  await button('Salvar na lista').click()
  await list().getByText('Cupom fora do lugar').waitFor()

  await sentinel.app.close()
  await start()
  await button('Lista de bugs, 3').click()
  await list().getByText('Cupom fora do lugar').waitFor()
  await shot('lista-guardada')
  await list().getByRole('button', { name: 'Criar um bug só' }).click()
  await ui.getByText('Bug 4 salvo, com 3 itens.').waitFor()
  await button('Marcar vários').waitFor()
  const [one] = await bugs()
  expect(one!.items.map(({ evidence }) => evidence.element!.selector)).toEqual(['#cupom', '#frete'])
  expect(one!.items[0]!.description).toBe('Deveria ficar ao lado do total')
  // Cobrir a captura de um item troca só a dele.
  const { name } = one!.items[0]!.images[0]!
  const covered = await api<string>('bugImage', one!.id, name)
  await api('replaceBugImage', one!.id, name, covered, [])
  expect(await api<string>('bugImage', one!.id, name)).toBe(covered)
})

it('com o modelo do relato, diz qual item falta completar e não cria nenhum', async () => {
  const { bugTemplate } = await api<{ bugTemplate: object }>('getSettings')
  await api('setSettings', { bugTemplate: { ...bugTemplate, sections: ['Resultado esperado'] } })
  await button('Marcar vários').click()
  await clickSite('total')
  await list().getByText(/Resultado esperado/).waitFor()
  await list().getByRole('button', { name: 'Criar bug' }).click()
  await list().getByRole('alert').getByText(/Nenhum bug foi criado\. Item 1: .*Resultado esperado/).waitFor()
  await shot('lista-incompleta')
  expect(await bugs()).toHaveLength(4)
  await api('setSettings', { bugTemplate })
  await list().getByRole('button', { name: 'Descartar', exact: true }).click()
  await list().getByRole('button', { name: 'Descartar tudo' }).click()
  await list().getByText('Clique em cada elemento com defeito.').waitFor()
  await list().getByRole('button', { name: 'Fechar a lista' }).click()
})

it('um teste iniciado com a marcação ligada clica no site, e não na lista', async () => {
  await button('Marcar vários').click()
  await list().getByText('Clique em cada elemento com defeito.').waitFor()
  await api('setSettings', { testBrowser: 'embutido' })
  const { id } = await api<{ id: number }>('saveTest', { id: null, feature: 'Carrinho', name: 'Clicar no total', folder: '', tags: [], covers: [], steps: [{ action: 'abrir', url: `${origin}/carrinho` }, { action: 'clicar', target: { label: 'total', selectors: ['#total'] } }], examples: null })
  const { lastRun } = await api<{ lastRun: { ok: boolean; message: string } }>('runTest', id)
  expect(lastRun).toMatchObject({ ok: true })
  expect(await inSite('window.cliques')).toBe(1)
  expect(await ui.getByRole('button', { name: /^Lista de bugs, [1-9]/ }).count()).toBe(0)
  if (await list().isVisible()) await list().getByRole('button', { name: 'Fechar a lista' }).click()
})

it('abrir outro relato desliga a marcação', async () => {
  await button('Marcar vários').click()
  await list().getByText('Clique em cada elemento com defeito.').waitFor()
  await ui.locator('tr.failed', { hasText: '/api/cupom' }).first().click()
  await button('Relatar requisição').click()
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor()
  await button('Descartar relato').click()
  await clickSite('total')
  await vi.waitFor(async () => expect(await inSite('window.cliques')).toBeGreaterThan(1))
  if (await list().isVisible()) await list().getByRole('button', { name: 'Fechar a lista' }).click()
})

it('fechar um relato escrito pergunta, e um sem mudança fecha direto', async () => {
  await reportElement('total')
  await button('Descartar relato').click()
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor({ state: 'detached' })
  await reportElement('total')
  await ui.getByLabel('Descrição').fill('O total está cortado')
  await button('Descartar relato').click()
  const question = ui.getByRole('alertdialog')
  await shot('relato-descartar')
  await question.getByRole('button', { name: 'Continuar escrevendo' }).click()
  expect(await ui.getByLabel('Descrição').inputValue()).toBe('O total está cortado')
  await button('Descartar relato').click()
  await question.getByRole('button', { name: 'Descartar', exact: true }).click()
  await ui.getByRole('heading', { name: 'Novo bug' }).waitFor({ state: 'detached' })
})

it('avisa do bug parecido, junta nele ou salva assim mesmo', async () => {
  await reportElement('cupom')
  await ui.getByLabel('Descrição').fill('Outro problema no cupom')
  await button('Salvar bug').click()
  const similar = ui.getByRole('group', { name: 'Bug parecido' })
  await similar.getByText('mesmo elemento da mesma tela, no item 2: Cupom fora do lugar').waitFor()
  await shot('bug-parecido')
  expect(await bugs()).toHaveLength(4)
  // Abrir o outro bug não perde o que foi escrito.
  await similar.getByRole('button', { name: 'Abrir o bug 2' }).click()
  await ui.getByRole('region', { name: 'Bug 2' }).waitFor()
  await nav('Navegador')
  expect(await ui.getByLabel('Descrição').inputValue()).toBe('Outro problema no cupom')
  await button('Salvar bug').click()
  await similar.getByRole('button', { name: 'Juntar ao bug 2' }).click()
  await ui.getByText('Relato juntado ao bug 2.').waitFor()
  expect((await bugs()).find(({ id }) => id === 2)!.items.map(({ description }) => description)).toEqual(['Outro problema no cupom'])

  await reportElement('cupom')
  await button('Adicionar à lista').click()
  await list().getByRole('listitem').waitFor()
  await list().getByRole('button', { name: /^Tirar da lista/ }).click()
  await list().getByText('Nada na lista ainda.').waitFor()
  await list().getByRole('button', { name: 'Fechar a lista' }).click()

  await reportElement('cupom')
  await button('Salvar bug').click()
  await similar.getByRole('button', { name: 'Salvar assim mesmo' }).click()
  await ui.getByText('Bug 5 salvo.').waitFor()
})

it('junta bugs na página Bugs, com a escolha do principal, e separa um item', async () => {
  await nav('Bugs')
  await ui.getByLabel('Selecionar o bug 1').check()
  await ui.getByLabel('Selecionar o bug 3').check()
  await button('Juntar em um').click()
  const dialog = ui.getByRole('dialog', { name: 'Juntar 2 bugs em um?' })
  await dialog.getByRole('radio', { name: /nº 3/ }).check()
  await shot('juntar')
  await dialog.getByRole('button', { name: 'Juntar em um' }).click()
  await ui.getByText('2 bugs juntados no bug 3.').waitFor()
  const detail = ui.getByRole('region', { name: 'Bug 3' })
  await detail.getByText(/^Item 2:/).click()
  await detail.locator('.item-body img').first().waitFor()
  await shot('bug-com-itens')
  expect((await bugs()).map(({ id }) => id).sort()).toEqual([2, 3, 4, 5])
  await detail.getByRole('button', { name: 'Separar' }).click()
  await ui.getByRole('dialog').getByRole('button', { name: 'Separar' }).click()
  await ui.getByRole('region', { name: 'Bug 6' }).waitFor()
  const all = await bugs()
  expect(all.find(({ id }) => id === 6)!.evidence.element!.selector).toBe('#total')
  expect(all.find(({ id }) => id === 3)!.items).toEqual([])
  expect(sentinel.errors).toEqual([])
})
