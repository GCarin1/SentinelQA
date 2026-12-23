import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { downloadTool, findTool, parseDevices, shellQuote } from '../src/main/android/adb'
import { apkPackage } from '../src/main/android/apk'
import { installProblem } from '../src/main/android/helper'
import { elementAt, focusedField, isPackage, mapFiles, readScreen, ScreenMapper, type AppMap } from '../src/shared/android'
import { tree } from './fake-android'

const text = (value: string, y: number, extra: Record<string, string> = {}) => ({ tag: 'android.widget.TextView', at: { text: value, ...extra }, box: [0, y, 300, 40] as [number, number, number, number] })
const field = (id: string, value: string, y: number, extra: Record<string, string> = {}) => ({
  tag: 'android.widget.EditText',
  at: { 'resource-id': `exemplo.loja:id/${id}`, text: value, clickable: 'true', ...extra },
  box: [0, y, 300, 40] as [number, number, number, number],
})
const button = (value: string, y: number, extra: Record<string, string> = {}) => ({ tag: 'android.widget.Button', at: { text: value, clickable: 'true', ...extra }, box: [0, y, 120, 40] as [number, number, number, number] })
const find = (xml: string, y: number) => elementAt(readScreen(xml), 5, y)!

describe('elementos da tela', () => {
  it('escolhe o localizador mais estável de cada elemento', () => {
    const xml = tree([
      button('Aplicar', 0, { 'resource-id': 'exemplo.loja:id/aplicar' }),
      button('', 50, { 'content-desc': 'Fechar' }),
      text('Total', 100),
      text('Repetido', 150),
      text('Repetido', 200),
    ])
    expect(find(xml, 5)).toMatchObject({ kind: 'Botão', label: 'Aplicar', best: 'id', fragile: false, xpath: '//android.widget.Button[@resource-id="exemplo.loja:id/aplicar"]' })
    expect(find(xml, 55)).toMatchObject({ label: 'Fechar', best: 'descricao', xpath: '//android.widget.Button[@content-desc="Fechar"]' })
    expect(find(xml, 105)).toMatchObject({ best: 'xpath', fragile: false, xpath: '//android.widget.TextView[@text="Total"]' })
    expect(find(xml, 205)).toMatchObject({ fragile: true, xpath: '/hierarchy/android.widget.FrameLayout/android.widget.TextView[3]' })
  })
  it('lê textos com aspas, sinais e quebras que o Android codifica', () => {
    const xml = tree([text('Diz "oi" & <tchau>', 0), text(`Aspas " e '`, 50)])
    expect(find(xml, 5)).toMatchObject({ text: 'Diz "oi" & <tchau>', xpath: `//android.widget.TextView[@text='Diz "oi" & <tchau>']` })
    expect(find(xml, 55).xpath).toBe(`//android.widget.TextView[@text=concat("Aspas ", '"', " e '")]`)
  })
  it('não guarda o que foi digitado, nem senha', () => {
    const xml = tree([field('email', 'ana@exemplo.com', 0, { hint: 'E-mail' }), field('senha', 'segredo1', 50, { password: 'true' }), field('busca', 'a "b"', 100)])
    expect(find(xml, 5)).toMatchObject({ kind: 'Campo', label: 'E-mail', text: '' })
    expect(JSON.stringify(readScreen(xml))).not.toMatch(/ana@|segredo1|a \\"b/)
  })
  it('sabe o que já está no campo em foco', () => {
    expect(focusedField(tree([field('a', 'x', 0), field('b', 'diz "oi"', 50, { focused: 'true' })]))).toEqual({ text: 'diz "oi"', password: false })
    expect(focusedField(tree([field('b', 'Cupom', 50, { focused: 'true', 'showing-hint': 'true' })]))?.text).toBe('')
    expect(focusedField(tree([field('a', 'x', 0)]))).toBeNull()
  })
})

describe('mapa das telas', () => {
  const add = (mapper: ScreenMapper, views: Parameters<typeof tree>[0], activity = 'exemplo.loja.Main', force = false) => mapper.add(readScreen(tree(views)), activity, force)

  it('separa telas da mesma activity e reconhece a volta', () => {
    const mapper = new ScreenMapper(false)
    const home = [text('Início', 0), button('Entrar', 100, { 'resource-id': 'exemplo.loja:id/entrar' })]
    const profile = [text('Perfil', 0), button('Sair', 100, { 'resource-id': 'exemplo.loja:id/sair' })]
    expect(add(mapper, home).isNew).toBe(true)
    expect(add(mapper, profile).isNew).toBe(true)
    expect(add(mapper, home)).toMatchObject({ isNew: false, changed: false })
    expect(mapper.screens.map(({ name }) => name)).toEqual(['Início', 'Perfil'])
  })
  it('ao rolar, completa a mesma tela', () => {
    const mapper = new ScreenMapper(false)
    const list = (first: number, shift: number) => Array.from({ length: 4 }, (_, index) => button(`Opção ${'abcdefghij'[first + index]}`, 100 + index * 50 - shift))
    add(mapper, list(0, 0))
    expect(add(mapper, list(2, 20))).toMatchObject({ isNew: false, changed: true })
    expect(mapper.screens[0]!.elements.map(({ text }) => text)).toEqual(['Opção a', 'Opção b', 'Opção c', 'Opção d', 'Opção e', 'Opção f'])
  })
  it('ao trocar de aba, a barra comum não junta duas telas', () => {
    const mapper = new ScreenMapper(false)
    const bar = [button('Loja', 600, { 'resource-id': 'exemplo.loja:id/aba_loja' }), button('Conta', 650, { 'resource-id': 'exemplo.loja:id/aba_conta' })]
    const tab = (name: string) => ['a', 'b', 'c'].map((item, index) => button(`${name} ${item}`, 100 + index * 50, { 'resource-id': `exemplo.loja:id/${name}_${item}` }))
    add(mapper, [...tab('loja'), ...bar])
    expect(add(mapper, [...tab('conta'), ...bar]).isNew).toBe(true)
  })
  it('um contador não cria telas nem enche a lista', () => {
    const mapper = new ScreenMapper(false)
    for (let left = 60; left > 0; left--) add(mapper, [button('Reenviar', 100), text(`Espere ${left} s`, 200)])
    expect(mapper.screens).toHaveLength(1)
    expect(mapper.screens[0]!.elements.length).toBeLessThanOrEqual(4)
  })
  it('guarda como nova a tela que a pessoa pede, com nome sem repetição', () => {
    const mapper = new ScreenMapper(false)
    const home = [text('Início', 0), button('Entrar', 100)]
    add(mapper, home)
    expect(add(mapper, home, undefined, true)).toMatchObject({ isNew: true, screen: { name: 'Início 2' } })
    mapper.rename(2, '  Início com oferta ')
    mapper.remove(1)
    expect(mapper.screens.map(({ name }) => name)).toEqual(['Início com oferta'])
  })
  it('com o mascaramento ligado, esconde dados pessoais dos textos e dos XPaths', () => {
    const mapper = new ScreenMapper(true)
    add(mapper, [text('Conta', 0), text('ana@exemplo.com', 200)])
    expect(JSON.stringify(mapper.screens)).not.toContain('ana@')
  })
  it('entrega os mesmos elementos em quatro formatos', () => {
    const mapper = new ScreenMapper(false)
    add(mapper, [text('Início | loja', 0), button('Entrar "já"', 100, { 'resource-id': 'exemplo.loja:id/entrar' }), text('=SOMA(1)', 300)])
    const map: AppMap = { package: 'exemplo.loja', version: '3.4.1', device: 'Nimbo X2, Android 15', startedAt: '2026-01-01', running: true, outside: false, screens: mapper.screens }
    const files = mapFiles(map)
    expect(files['mapa.md']).toContain('| Entrar "já" | Botão | Identificador | `exemplo.loja:id/entrar` |')
    expect(files['mapa.md']).toContain('| Início \\| loja | Texto |')
    expect(files['mapa.csv']).toContain(`"'=SOMA(1)"`)
    expect(JSON.parse(files['mapa.json']!)).not.toHaveProperty('running')
    expect(files['localizadores.py']).toContain('class InicioLoja:')
    expect(files['localizadores.py']).toContain('    ENTRAR = (AppiumBy.ID, "exemplo.loja:id/entrar")')
  })
})

describe('ferramenta do Android', () => {
  const zip = zipSync({ 'platform-tools/adb': Buffer.from('novo'), 'platform-tools/adb.exe': Buffer.from('novo'), '../fora.txt': Buffer.from('x'), 'platform-tools/../../fora2.txt': Buffer.from('x') })
  const source = { url: 'https://exemplo/f.zip', sha256: createHash('sha256').update(zip).digest('hex') }
  const folder = () => mkdtempSync(join(tmpdir(), 'sentinel-tool-'))

  it('baixa, confere e instala só os arquivos esperados', async () => {
    const at = join(folder(), 'android')
    const path = await downloadTool(async () => new Response(new Uint8Array(zip)), at, () => {}, source)
    expect(readFileSync(path, 'utf8')).toBe('novo')
    expect(existsSync(join(at, 'fora.txt')) || existsSync(join(at, '..', 'fora.txt')) || existsSync(join(at, '..', 'fora2.txt'))).toBe(false)
    expect(findTool(at, {})).toBe(path)
  })
  it('descarta um arquivo trocado e mantém a ferramenta que já existia', async () => {
    const at = folder()
    mkdirSync(join(at, 'platform-tools'))
    const old = join(at, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb')
    writeFileSync(old, 'antigo')
    await expect(downloadTool(async () => new Response('outra coisa'), at, () => {}, source)).rejects.toThrow('não é o oficial')
    await expect(downloadTool(async () => new Response('', { status: 403 }), at, () => {}, source)).rejects.toThrow('Confira a internet')
    expect(readFileSync(old, 'utf8')).toBe('antigo')
  })
  it('reconhece a situação de cada aparelho', () => {
    expect(parseDevices('List of devices attached\nA1 device product:x model:Nimbo_X2 device:y\nB2\tunauthorized usb:1\nC3 offline\n* daemon started\n')).toEqual([
      { serial: 'A1', model: 'Nimbo X2', state: 'pronto' },
      { serial: 'B2', model: 'B2', state: 'sem-autorizacao' },
      { serial: 'C3', model: 'C3', state: 'indisponivel' },
    ])
  })
  it('lê o pacote de um APK e recusa outros arquivos', () => {
    const helper = join(dirname(createRequire(import.meta.url).resolve('appium-uiautomator2-server/package.json')), 'apks', 'appium-uiautomator2-server-debug-androidTest.apk')
    expect(apkPackage(helper)).toBe('io.appium.uiautomator2.server.test')
    const bad = join(folder(), 'x.apk')
    writeFileSync(bad, 'não é zip')
    expect(() => apkPackage(bad)).toThrow('não é um APK')
    expect(() => apkPackage('app.aab')).toThrow('.aab')
  })
  it('nada digitado vira comando no celular', () => {
    expect(shellQuote(`a'; rm -rf /; '`)).toBe(`'a'\\''; rm -rf /; '\\'''`)
    expect(isPackage('exemplo.loja; reboot')).toBe(false)
    expect(isPackage('exemplo.loja')).toBe(true)
  })
  it('explica por que o celular recusou a instalação', () => {
    expect(installProblem('Failure [INSTALL_FAILED_USER_RESTRICTED: x]')).toContain('Instalar via USB')
    expect(installProblem('Failure [INSTALL_FAILED_ALGO_NOVO]')).toContain('INSTALL_FAILED_ALGO_NOVO')
  })
})
