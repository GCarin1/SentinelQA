import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { TestApp } from './app'
import { FakeAndroid, HEIGHT, WIDTH } from './fake-android'

const hidden = randomUUID().slice(0, 8)
const phone = new FakeAndroid()
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const button = (name: string | RegExp) => ui.getByRole('button', { name, exact: typeof name === 'string' })
const panel = (name: string) => ui.getByRole('complementary', { name, exact: true })
const lines = () => panel('Gravação').locator('.steps li').allInnerTexts()
const until = (check: () => unknown) => vi.waitFor(check, { timeout: 15_000, interval: 100 })
const tap = async (x: number, y: number) => {
  const box = (await ui.locator('.device').boundingBox())!
  await ui.locator('.device').click({ position: { x: (x / WIDTH) * box.width, y: (y / HEIGHT) * box.height } })
}
const record = async () => {
  await button('Aplicativo').click()
  await button('Gravar teste').click()
  await panel('Gravação').waitFor()
}
const save = async (name: string) => {
  await panel('Gravação').getByLabel('Funcionalidade').fill('Compra')
  await panel('Gravação').getByLabel('Cenário').fill(name)
  await button('Salvar teste').click()
  await ui.getByText(/Teste \d+ salvo/).waitFor()
}
const run = async (name: string, result: 'Passou' | 'Falhou') => {
  await button('Testes').click()
  await sentinel.openItem(name)
  await ui.locator('.detail-head').getByRole('button', { name: 'Executar', exact: true }).click()
  await ui.locator('.detail-head').getByText(result, { exact: true }).waitFor({ timeout: 25_000 })
}

beforeAll(async () => {
  phone.full = true
  await phone.start()
  phone.plug()
  process.env['SENTINELQA_ADB'] = phone.adb
  await sentinel.launch()
  ui = sentinel.ui
  await button('Aplicativo').click()
  await button('exemplo.loja').click()
  await panel('Aplicativo').waitFor()
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  delete process.env['SENTINELQA_ADB']
  await sentinel.app?.close()
  phone.stop()
}, 20_000)

it('o que a pessoa faz no celular vira um teste, sem mostrar a senha', async () => {
  await record()
  await tap(100, 120)
  await until(async () => expect(await lines()).toEqual(['Dado que abro o aplicativo "exemplo.loja"', 'Quando toco em "Ver carrinho"']))
  await tap(100, 140)
  await until(async () => expect(await lines()).toHaveLength(3))
  await until(() => expect(phone.keyboard).toBe(false))
  await ui.keyboard.type('QA10')
  // O acento composto chega só como caractere, sem a tecla correspondente.
  await sentinel.app.evaluate(({ BrowserWindow }) => {
    for (const keyCode of ['ç', 'ã']) BrowserWindow.getAllWindows()[0]!.webContents.sendInputEvent({ type: 'char', keyCode })
  })
  await until(async () => expect((await lines()).at(-1)).toBe('E preencho "Cupom" com "QA10çã"'))
  await tap(100, 290)
  await ui.keyboard.type(hidden)
  await until(async () => expect((await lines()).at(-1)).toBe('E preencho "Senha" com a senha de teste'))
  await tap(60, 220)
  await until(async () => expect((await lines()).at(-1)).toBe('E toco em "Aplicar cupom"'))
  await button('Verificar elemento').click()
  await ui.getByText('O aplicativo não recebe esse toque').waitFor()
  await sentinel.uiShot('android-gravar')
  const touches = phone.calls.length
  await tap(100, 360)
  await until(async () => expect((await lines()).at(-1)).toBe('Então vejo o texto "Cupom QA10çã aplicado"'))
  expect(phone.calls).toHaveLength(touches)
  expect(await panel('Gravação').innerText()).not.toContain(hidden)
  await save('Aplica o cupom')
})

it('o teste gravado roda no celular sem IA e mostra o aparelho', async () => {
  await run('Aplica o cupom', 'Passou')
  expect([phone.typed, phone.password, phone.cleared]).toEqual(['QA10çã', hidden, 0])
  expect(await ui.locator('.detail-head').innerText()).toContain('no Nimbo X2, Android 15')
  expect(await button('Ver código').count()).toBe(0)
  await sentinel.uiShot('android-teste')
  await ui.getByLabel('Buscar testes').fill('aplicativo')
  expect(await ui.locator('.test-row [data-row]').count()).toBe(1)
  await ui.getByLabel('Buscar testes').fill('')
  await sentinel.more('Exportar')
  await ui.getByText(/Exportado em/).waitFor()
  const [file, ...others] = readdirSync(sentinel.exports)
  expect(others).toEqual([])
  expect(readFileSync(join(sentinel.exports, file!), 'utf8')).toContain('E preencho "Senha" com a senha de teste')
})

it('avisa quando só a posição serve, desfaz e descarta', async () => {
  await record()
  await tap(100, 120)
  await tap(150, 460)
  await ui.getByText('Esse toque foi gravado pela posição').waitFor()
  expect(await lines()).toHaveLength(3)
  await button('Desfazer').click()
  await until(async () => expect(await lines()).toHaveLength(2))
  await button('Voltar no celular').click()
  await until(async () => expect((await lines()).at(-1)).toBe('E volto para a tela anterior'))
  // O celular fica com a gravação: nada mais pode tomá-lo.
  expect(await button('Mapear telas').count()).toBe(0)
  expect(await button(/^exemplo\.loja/).isDisabled()).toBe(true)
  phone.broken = true
  await tap(100, 120)
  await ui.getByText(/^O aplicativo fechou por um erro/).waitFor()
  phone.broken = false
  await button('Descartar').click()
  await button('Descartar gravação').click()
  await panel('Aplicativo').waitFor()
})

it('só limpa os dados com a opção ligada', async () => {
  expect(phone.cleared).toBe(0)
  await button('Testes').click()
  await sentinel.runOptions()
  await ui.getByLabel(/^Limpar os dados do aplicativo/).click()
  await ui.keyboard.press('Escape')
  await run('Aplica o cupom', 'Passou')
  await until(() => expect(phone.cleared).toBe(1))
  await sentinel.runOptions()
  await ui.getByLabel(/^Limpar os dados do aplicativo/).click()
  await ui.keyboard.press('Escape')
})

it('o aplicativo que fecha sozinho aparece como motivo da falha', async () => {
  phone.broken = true
  await run('Aplica o cupom', 'Falhou')
  await ui.locator('.steps').getByText('O aplicativo fechou sozinho neste passo.').waitFor()
  expect(await button('Relatar bug').count()).toBe(1)
  expect(await button('Propor correção com IA').count()).toBe(0)
  await sentinel.uiShot('android-falha')
  phone.broken = false
})

it('sair da tela enquanto o celular ainda conecta não deixa a depuração presa', async () => {
  await button('Testes').click()
  await sentinel.openItem('Aplica o cupom')
  const seen = await ui.evaluate(async () => {
    const seen: boolean[] = []
    ;(window as any).sentinel.on('debug', (on: boolean) => seen.push(on))
    const press = (name: string) => [...document.querySelectorAll<HTMLElement>('button')].find((item) => item.textContent!.trim() === name)!.click()
    press('Depurar')
    await new Promise((done) => setTimeout(done, 0))
    press('Bugs')
    await new Promise((done) => setTimeout(done, 3000))
    return seen
  })
  expect(seen.filter(Boolean).length).toBe(seen.filter((on) => !on).length)
  await ui.evaluate(async () => {
    const { startDebug, stopDebug, listTests } = (window as any).sentinel
    const [{ steps }] = await listTests()
    const starts = [1, 2, 3].map(() => startDebug({ id: null, steps }).catch(() => {}))
    await stopDebug()
    await Promise.all(starts)
  })
  await expect(ui.evaluate(() => (window as any).sentinel.debugStep({ action: 'ver-texto', value: 'x' }, null, 0))).rejects.toThrow('A depuração terminou')
  await button('Testes').click()
}, 40_000)

it('sem celular, o grupo informa o que não rodou e o resultado anterior fica', async () => {
  phone.unplug()
  await button(/^Executar todos/).click()
  await ui.getByText('Nenhum aparelho conectado. 1 teste de aplicativo não foi executado.').waitFor({ timeout: 20_000 })
  expect(await ui.locator('.test-row [data-row]').innerText()).toContain('Falhou')
})
