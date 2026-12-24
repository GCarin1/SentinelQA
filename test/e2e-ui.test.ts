import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Store } from '../src/main/store'
import { TestApp } from './app'
import { ExampleSystem } from './system'

const system = new ExampleSystem()
const sentinel = new TestApp('return {}')
let ui: TestApp['ui']
const button = (name: string) => ui.getByRole('button', { name, exact: true })
const stage = async () => (await ui.locator('.stage').boundingBox())!
/** Posição e visibilidade da camada nativa que mostra o site. */
const site = () =>
  sentinel.app.evaluate(() => {
    const { BrowserWindow } = process.mainModule!.require('electron') as typeof import('electron')
    const view = BrowserWindow.getAllWindows()[0]!.contentView.children.find((child) => 'webContents' in child)!
    return { ...view.getBounds(), visible: view.getVisible() }
  })

beforeAll(async () => {
  await system.start()
  const store = new Store(join(sentinel.dir, 'dados'))
  for (const name of ['Entra', 'Sai']) store.addTest({ feature: 'Acesso', name, viewport: null, steps: [{ action: 'abrir', url: `${system.origin}/login` }] })
  store.close()
  await sentinel.launch()
  ui = sentinel.ui
}, 60_000)
beforeEach(() => sentinel.explainFailure())
afterAll(async () => {
  await sentinel.app?.close()
  system.stop()
}, 20_000)

it('começa na tela inicial, sem a camada do site por cima', async () => {
  await ui.getByRole('heading', { name: 'Abra o sistema que você vai testar' }).waitFor()
  expect((await site()).visible).toBe(false)
  await ui.getByLabel('Site para testar').fill(`${system.origin}/login`)
  await button('Abrir site').click()
  await vi.waitFor(async () => expect((await site()).visible).toBe(true))
  await ui.getByLabel('Site para testar').waitFor({ state: 'detached' })
})

it('o site acompanha o painel recolhido e a altura escolhida', async () => {
  const fits = () =>
    vi.waitFor(async () => {
      const [area, view] = [await stage(), await site()]
      expect(Math.abs(view.x - area.x)).toBeLessThanOrEqual(1)
      expect(Math.abs(view.y - area.y)).toBeLessThanOrEqual(1)
      expect(Math.abs(view.height - area.height)).toBeLessThanOrEqual(1)
    })
  await fits()
  const { height } = await stage()
  await ui.getByRole('separator', { name: 'Altura do painel' }).press('ArrowUp')
  await vi.waitFor(async () => expect((await stage()).height).toBe(height - 24))
  await fits()
  await button('Recolher o painel').click()
  await vi.waitFor(async () => expect((await stage()).height).toBeGreaterThan(height + 100))
  await fits()
  await button('Recolher a barra lateral').click()
  await vi.waitFor(async () => expect((await stage()).x).toBe(60))
  await fits()
  await button('Expandir a barra lateral').click()
  await vi.waitFor(async () => expect((await stage()).x).toBe(204))
})

it('o aviso no Navegador não fica atrás do site', async () => {
  const clear = () =>
    vi.waitFor(async () => {
      const [toast, view] = [(await ui.locator('.toast').boundingBox())!, await site()]
      expect(toast.y).toBeGreaterThanOrEqual(view.y + view.height)
    })
  const warn = async () => {
    await ui.getByLabel('Endereço').fill('http://')
    await ui.getByLabel('Endereço').press('Enter')
    await ui.locator('.toast[data-open=true]').waitFor()
  }
  await warn()
  await clear()
  await sentinel.uiShot('aviso-com-painel-recolhido')
  await button('Fechar aviso').click()
  await button('Abrir o painel').click()
  await warn()
  await clear()
  await button('Fechar aviso').click()
  await ui.locator('.toast').waitFor({ state: 'hidden' })
})

it('o menu Mais e a pergunta de exclusão funcionam pelo teclado', async () => {
  await button('Testes').click()
  const count = () => ui.locator('.bug-list button').count()
  await ui.locator('.bug-list button').first().click()
  await button('Mais').focus()
  await ui.keyboard.press('Enter')
  await ui.getByRole('menuitem', { name: 'Exportar' }).waitFor()
  const focused = () => ui.evaluate(() => document.activeElement?.textContent?.trim())
  await vi.waitFor(async () => expect(await focused()).toBe('Exportar'))
  await ui.keyboard.press('ArrowUp')
  expect(await focused()).toBe('Excluir')
  await sentinel.uiShot('menu-mais')
  await ui.keyboard.press('Enter')
  await ui.getByRole('heading', { name: 'Excluir este teste?' }).waitFor()
  // O Enter imediato cai na opção segura.
  expect(await focused()).toBe('Cancelar')
  await sentinel.uiShot('pergunta')
  await ui.keyboard.press('Enter')
  await ui.locator('.dialog').waitFor({ state: 'hidden' })
  expect(await count()).toBe(2)
  await sentinel.more('Excluir')
  await ui.keyboard.press('Escape')
  await ui.locator('.dialog').waitFor({ state: 'hidden' })
  expect(await count()).toBe(2)
  await sentinel.more('Excluir')
  await ui.keyboard.press('Tab')
  await ui.keyboard.press('Enter')
  await vi.waitFor(async () => expect(await count()).toBe(1))
})

it('arrastar um arquivo importa, e um tipo não aceito é recusado', async () => {
  await button('Conhecimento').click()
  const drop = async (name: string, content: string) => {
    const file = join(sentinel.dir, name)
    writeFileSync(file, content)
    // Um arquivo vindo de um campo tem caminho no disco, como o arrastado do Explorador.
    await ui.evaluate(() => {
      const input = Object.assign(document.createElement('input'), { type: 'file', id: 'origem' })
      input.hidden = true
      document.body.append(input)
    })
    await ui.locator('#origem').setInputFiles(file)
    await ui.locator('.drop').evaluate((area) => {
      const input = document.querySelector<HTMLInputElement>('#origem')!
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(input.files![0]!)
      input.remove()
      area.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }))
    })
  }
  await drop('regras.md', 'Só gerente aprova.')
  await vi.waitFor(async () => expect(await ui.getByLabel('Conteúdo').inputValue()).toBe('Só gerente aprova.'))
  await drop('programa.exe', 'x')
  await ui.getByText('programa.exe não é aceito').waitFor()
  expect(await ui.locator('.bug-list button').count()).toBe(1)
  // O mesmo arquivo de novo não duplica. A versão nova pergunta antes, e trocar deixa um só.
  await drop('regras.md', 'Só gerente aprova.')
  await drop('regras.md', 'Só diretor aprova.')
  await ui.getByRole('heading', { name: 'Trocar regras.md?' }).waitFor()
  await sentinel.uiShot('documento-repetido')
  await ui.getByRole('button', { name: 'Trocar pelo novo' }).click()
  await vi.waitFor(async () => expect(await ui.getByLabel('Conteúdo').inputValue()).toBe('Só diretor aprova.'))
  expect(await ui.locator('.bug-list button').count()).toBe(1)
  await drop('regras.md', 'Só o dono aprova.')
  await ui.getByRole('button', { name: 'Manter os dois' }).click()
  await vi.waitFor(async () => expect(await ui.locator('.bug-list button').count()).toBe(2))
  await drop('vazio.txt', '  ')
  await ui.getByText('vazio.txt está vazio').waitFor()
  expect(await ui.locator('.bug-list button').count()).toBe(2)
})

it('com "reduzir movimento", nada anima', async () => {
  const moving = () =>
    ui.evaluate(() =>
      [...document.querySelectorAll('*')].filter((element) => {
        const { animationName, transitionDuration } = getComputedStyle(element)
        return animationName !== 'none' || transitionDuration.split(', ').some((time) => time !== '0s')
      }).length,
    )
  expect(await moving()).toBeGreaterThan(0)
  await ui.emulateMedia({ reducedMotion: 'reduce' })
  for (const page of ['Testes', 'Observabilidade', 'Configurações']) {
    await button(page).click()
    expect(await moving()).toBe(0)
  }
  expect(sentinel.errors).toEqual([])
})
