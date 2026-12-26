import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { exportManual } from '../src/main/exporter'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import { bugOfStep, checkScript, checkSession, currentStep, plainUrl, stateOf, workToMarkdown, type ExploratorySession, type ScriptRun } from '../src/shared/manual'

let store: Store
const text = { feature: 'Carrinho', title: 'Comprar com cupom', before: 'Um produto no carrinho', steps: [{ action: 'Aplicar o cupom', expected: 'O total diminui' }, { action: 'Finalizar', expected: '' }] }
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47])
beforeEach(() => void (store = new Store(mkdtempSync(join(tmpdir(), 'manual-')))))
afterEach(() => store.close())

it('confere o roteiro e a sessão que a pessoa escreveu', () => {
  expect(checkScript({ ...text, title: '  Nome ', steps: [...text.steps, { action: ' ', expected: '' }] })).toMatchObject({ title: 'Nome', steps: text.steps })
  expect(() => checkScript({ ...text, title: ' ' })).toThrow('nome')
  expect(() => checkScript({ ...text, steps: [{ action: '', expected: '' }] })).toThrow('pelo menos um passo')
  expect(() => checkScript({ ...text, steps: [{ action: '', expected: 'x' }] })).toThrow('passo 1')
  expect(checkSession(' Cupons ', 60)).toEqual({ title: 'Cupons', minutes: 60 })
  for (const [goal, minutes] of [['', 60], ['x', 1], ['x', 9_999], ['x', NaN]] as const) expect(() => checkSession(goal, minutes)).toThrow()
})

it('executa o roteiro, guarda cada resultado e o pior deles é o do roteiro', () => {
  const seen: unknown[] = []
  store.manual.onChange = (work) => void seen.push(work?.id ?? null)
  const { id: script } = store.manual.addScript(text)
  const run = store.manual.startScript(script, 'Homologação') as ScriptRun
  expect([stateOf(run), currentStep(run)]).toEqual(['incompleto', 0])
  // Um por vez, e o roteiro em uso não some.
  expect(() => store.manual.startSession('Outra', 60, '')).toThrow('em andamento')
  expect(() => store.manual.deleteScript(script)).toThrow('em andamento')
  store.manual.setResult(run.id, 0, 'falhou', 'O total não mudou')
  store.manual.linkBug(7, { step: 0 })
  // Mudar o roteiro não muda o que está sendo executado.
  store.manual.updateScript(script, { ...text, steps: [{ action: 'Outro', expected: '' }] })
  const now = store.manual.active as ScriptRun
  expect(now.steps.map(({ action, result }) => [action, result])).toEqual([['Aplicar o cupom', 'falhou'], ['Finalizar', null]])
  expect([stateOf(now), currentStep(now), now.bugs]).toEqual(['falhou', 1, [{ id: 7, step: 0 }]])
  expect(bugOfStep(now, 0).description).toBe('Passos:\n1. Aplicar o cupom\n\nResultado atual: O total não mudou\n\nResultado esperado: O total diminui\n\nAntes de começar: Um produto no carrinho')
  store.manual.finish(run.id)
  expect(store.manual.active).toBeNull()
  expect(seen.at(-1)).toBeNull()
  expect(() => store.manual.setResult(run.id, 1, 'passou', '')).toThrow('já foi concluído')
  expect(workToMarkdown(store.manual.work(run.id), [{ id: 7, title: 'Cupom\nignorado' }])).toContain('- Bug 7: Cupom ignorado (passo 1)')
  store.manual.deleteScript(script)
  expect(store.manual.works()).toHaveLength(1)
})

it('a sessão junta notas, telas, páginas e chamadas, sem os parâmetros do endereço', () => {
  const { id } = store.manual.startSession('Cupons vencidos', 60, '')
  store.manual.see({ url: 'https://loja.test/carrinho?pedido=12#x', calls: ['POST https://loja.test/api -> 500'] })
  store.manual.see({ url: 'https://loja.test/carrinho?outro=1', calls: ['POST https://loja.test/api -> 500'] })
  store.manual.addNote(id, 'problema', 'Cobrou duas vezes', { url: 'https://loja.test/pagar?pedido=1', calls: [] }, png)
  expect(() => store.manual.addNote(id, 'nota', '  ', { url: '', calls: [] })).toThrow('Escreva')
  const session = store.manual.finish(id, 'Faltou o cartão salvo') as ExploratorySession
  expect(session).toMatchObject({ pages: ['https://loja.test/carrinho', 'https://loja.test/pagar'], calls: ['POST https://loja.test/api -> 500'], summary: 'Faltou o cartão salvo' })
  const image = session.notes[0]!.image!
  expect(store.manual.image(id, image)).toEqual(png)
  expect(store.manual.image(id, '../sentinelqa.db')).toBeNull()
  const file = exportManual(store, session, workToMarkdown(session, []), mkdtempSync(join(tmpdir(), 'saida-')))
  expect(readFileSync(file, 'utf8')).toContain(`![Cobrou duas vezes](${image})`)
  expect(readFileSync(join(dirname(file), image))).toEqual(png)
  store.manual.deleteWork(id)
  expect(store.manual.image(id, image)).toBeNull()
  expect(plainUrl('about:blank')).toBe('')
})

it('o perfil leva os roteiros e o que foi feito, sem repetir e sem as telas', () => {
  const { id: script } = store.manual.addScript(text)
  store.manual.finish(store.manual.startScript(script, '').id)
  const { id } = store.manual.startSession('Conta de ana@loja.test', 30, '')
  store.manual.addNote(id, 'tela', '', { url: '', calls: [] }, png)
  const file = exportProfile(store)
  const other = new Store(mkdtempSync(join(tmpdir(), 'manual-outro-')))
  importProfile(other, file)
  importProfile(other, file)
  expect(other.manual.scripts()).toMatchObject([text])
  expect(other.manual.works().map(({ kind }) => kind).sort()).toEqual(['roteiro', 'sessao'])
  // O que estava em andamento lá não fica em andamento aqui.
  expect(other.manual.active).toBeNull()
  expect(JSON.stringify(other.manual.works())).not.toMatch(/ana@loja|\.png/)
  other.close()
})
