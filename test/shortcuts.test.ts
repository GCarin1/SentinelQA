import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import { checkPreferences, TEXT_SIZES } from '../src/shared/preferences'
import { ariaKeys, assignKeys, cleanShortcuts, conflictsOf, FIXED, keysOf, keysProblem, SHORTCUTS, shortcutKeys, showKeys } from '../src/shared/shortcuts'
import { zoomFor } from '../src/shared/text-size'

const press = (key: string, code = '', held: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'isComposing', boolean>> = {}) =>
  keysOf({ key, code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...held })
const usual = shortcutKeys({})

describe('leitura das teclas', () => {
  it('dá o mesmo nome no Windows, no Mac e com outra disposição de teclado', () => {
    expect(press('f', 'KeyF', { ctrlKey: true })).toBe('Mod+F')
    expect(press('f', 'KeyF', { metaKey: true })).toBe('Mod+F')
    expect(press('F', 'KeyF', { ctrlKey: true, shiftKey: true })).toBe('Mod+Shift+F')
    expect(press('!', 'Digit1', { ctrlKey: true, shiftKey: true })).toBe('Mod+Shift+1')
    expect(press('ƒ', 'KeyF', { altKey: true })).toBe('Alt+F')
    // No AZERTY, a letra vale mais que a posição.
    expect(press('a', 'KeyQ', { ctrlKey: true })).toBe('Mod+A')
    expect(press('ArrowDown', 'ArrowDown', { altKey: true })).toBe('Alt+ArrowDown')
    expect(press('+', 'Equal', { ctrlKey: true })).toBe('Mod+Plus')
    expect(press(' ', 'Space')).toBe('Space')
  })
  it('não lê nada enquanto só há Ctrl, em um acento, na composição e com AltGr', () => {
    expect(press('Control', 'ControlLeft', { ctrlKey: true })).toBe('')
    expect(press('Dead', 'BracketLeft')).toBe('')
    expect(press('a', 'KeyA', { isComposing: true })).toBe('')
    expect(keysOf({ key: 'q', code: 'KeyQ', ctrlKey: true, altKey: true, metaKey: false, shiftKey: false, getModifierState: (name) => name === 'AltGraph' })).toBe('')
  })
  it('mostra as teclas de cada sistema', () => {
    expect(showKeys('Mod+Alt+ArrowDown')).toBe('Ctrl+Alt+↓')
    expect(showKeys('Mod+Alt+ArrowDown', true)).toBe('Cmd+Option+↓')
    expect(showKeys('Mod+Plus')).toBe('Ctrl++')
    expect(ariaKeys('Mod+F')).toBe('Control+F')
    expect(ariaKeys('Mod+F', true)).toBe('Meta+F')
  })
})

describe('teclas recusadas', () => {
  it('as de fábrica servem', () => {
    expect(SHORTCUTS.filter(({ keys }) => keysProblem(keys) || keysProblem(keys, true))).toEqual([])
    expect(new Set([...SHORTCUTS, ...FIXED].map(({ id }) => id)).size).toBe(SHORTCUTS.length + FIXED.length)
    expect(SHORTCUTS.filter(({ id, keys }) => conflictsOf(id, keys, usual).length)).toEqual([])
  })
  it('explica a letra sozinha, a reservada e a que escreve símbolos', () => {
    expect(keysProblem('K')).toBe('Use Ctrl, Alt ou uma tecla de função, como F8. Uma letra sozinha atrapalharia a escrita.')
    expect(keysProblem('Shift+K')).toContain('Uma letra sozinha')
    expect(keysProblem('Mod+C')).toBe('Ctrl+C já tem um uso fixo. Escolha outra.')
    for (const keys of ['Mod+V', 'Mod+X', 'Mod+Z', 'Mod+A', 'Alt+F4', 'Tab', 'Mod+Tab', 'F1', 'Mod+Alt+0', 'Escape']) expect(keysProblem(keys), keys).toContain('uso fixo')
    for (const keys of ['Mod+Alt+K', 'Mod+Alt+7', 'Mod+Alt+;']) expect(keysProblem(keys), keys).toBe('Ctrl+Alt escreve símbolos em alguns teclados. Escolha outra.')
    expect(keysProblem('Mod+Alt+ArrowUp')).toBeNull()
    expect(keysProblem('Mod+Q')).toBeNull()
    expect(keysProblem('Mod+Q', true)).toBe('Cmd+Q já tem um uso fixo. Escolha outra.')
    expect(keysProblem('F8')).toBeNull()
  })
  it('não entende o que não está no formato', () => {
    for (const keys of ['', 'Mod', 'Mod+', 'Mod++', 'Ctrl+F', 'Alt+Mod+F', 'Mod+Mod+F', 'Mod+f', 'Mod+Banana', 'F99', 'Mod+ ']) expect(keysProblem(keys), keys).toBe('Esta tecla não serve para um atalho. Escolha outra.')
  })
})

describe('trocas', () => {
  it('guarda só o que mudou e deixa sem tecla quem a perdeu', () => {
    const own = assignKeys({}, 'buscar', 'Mod+B')
    expect(own).toEqual({ buscar: 'Mod+B', barra: '' })
    expect(shortcutKeys(own)).toMatchObject({ buscar: 'Mod+B', barra: '', testes: 'Mod+4' })
    // De volta ao padrão, nada sobra para guardar além de quem continua sem tecla.
    expect(assignKeys(own, 'buscar', 'Mod+F')).toEqual({ barra: '' })
    expect(assignKeys({ barra: '' }, 'barra', 'Mod+B')).toEqual({})
    expect(assignKeys({}, 'avancar', '')).toEqual({ avancar: '' })
  })
  it('a lista e a montagem podem repetir a tecla, e o aplicativo todo não', () => {
    expect(conflictsOf('avancar', 'Mod+Enter', usual)).toEqual([])
    expect(conflictsOf('buscar', 'Alt+ArrowDown', usual)).toEqual(['proximo', 'descer-passo'])
    expect(conflictsOf('executar', 'Mod+F', usual)).toEqual(['buscar'])
  })
  it('ignora o que veio inválido, repetido ou de uma ação que não existe', () => {
    const odd = { buscar: 'Mod+C', barra: 'Mod+Alt+K', agente: 7, testes: 'Mod+K', bugs: 'Mod+K', inventada: 'F8', executar: null, __proto__: { avancar: 'F8' } }
    expect(cleanShortcuts(odd)).toEqual({ testes: 'Mod+K' })
    expect(shortcutKeys(odd)).toEqual({ ...usual, testes: 'Mod+K' })
    // A de fábrica cede a uma escolhida, mesmo sem o vazio guardado.
    expect(shortcutKeys({ testes: 'Mod+F' })).toMatchObject({ testes: 'Mod+F', buscar: '' })
    for (const value of [null, undefined, 'x', 3, []]) expect(shortcutKeys(value)).toEqual(usual)
  })
  it('a gravação e o perfil importado passam pela mesma conferência', () => {
    expect(checkPreferences({ shortcuts: { buscar: 'Mod+K', barra: 'banana' } }).shortcuts).toEqual({ buscar: 'Mod+K' })
    const [source, target] = [0, 1].map(() => new Store(mkdtempSync(join(tmpdir(), 'atalhos-')))) as [Store, Store]
    source.saveSettings({ shortcuts: { buscar: 'Mod+K', barra: 'banana', testes: 'Mod+C' }, textSize: 'maior', density: 'compacta' })
    const { settings } = importProfile(target, exportProfile(source))
    expect(settings.shortcuts).toEqual({ buscar: 'Mod+K' })
    expect(settings).not.toHaveProperty('textSize')
    expect(settings).not.toHaveProperty('density')
    source.close()
    target.close()
  })
})

it('o texto cresce só até a página ter 1024 x 640', () => {
  expect(TEXT_SIZES.map((size) => zoomFor(size, 1920, 1080))).toEqual([1, 1.1, 1.25])
  expect(TEXT_SIZES.map((size) => zoomFor(size, 1024, 640))).toEqual([1, 1, 1])
  expect(zoomFor('maior', 1024, 600)).toBe(1)
  for (let width = 1024; width < 1500; width += 7)
    for (let height = 640; height < 1000; height += 13) {
      const zoom = zoomFor('maior', width, height)
      expect(width / zoom).toBeGreaterThanOrEqual(1024)
      expect(height / zoom).toBeGreaterThanOrEqual(640)
    }
})

it('as teclas que movem o cursor ou apagam em um campo são reservadas', () => {
  for (const keys of ['Mod+Backspace', 'Mod+Delete', 'Mod+ArrowLeft', 'Mod+Shift+ArrowLeft', 'Mod+Home', 'Mod+End', 'Mod+Insert', 'Mod+Shift+V', 'Alt+Backspace', 'Alt+ArrowLeft']) expect(keysProblem(keys), keys).not.toBeNull()
})
