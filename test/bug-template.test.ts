import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { buildPrompt, organize, parseBugText } from '../src/main/agents/organize'
import { exportProfile, importProfile } from '../src/main/profile'
import { Store } from '../src/main/store'
import { titleValues } from '../src/shared/bug-place'
import { checkBugTemplate, checkReport, joinNames, missingSections, onlyStart, readyToFill, reportRule, titleStart, withoutBlank, withSections, withStart, type BugSection } from '../src/shared/bug-template'
import { DEFAULT_LIMITS } from '../src/shared/budget'
import { DEFAULT_PREFERENCES } from '../src/shared/preferences'
import { evidence } from './fixtures'

const REQUIRED: BugSection[] = ['Passos para reproduzir', 'Resultado esperado']
const newStore = () => new Store(mkdtempSync(join(tmpdir(), 'modelo-')))

it('confere o modelo e explica um nome que não existe', () => {
  const base = DEFAULT_PREFERENCES.bugTemplate
  expect(base).toEqual({ severity: 'media', sections: [], title: '' })
  expect(checkBugTemplate({ severity: 'alta', sections: ['Resultado esperado', 'Resumo'], title: '  [{Ambiente}]  {pagina} ' })).toEqual({ severity: 'alta', sections: ['Resumo', 'Resultado esperado'], title: '[{Ambiente}] {pagina}' })
  expect(() => checkBugTemplate({ ...base, title: '[{modulo}]' })).toThrow('{modulo} não existe. Use {ambiente}, {página} ou {projeto}.')
  expect(() => checkBugTemplate({ ...base, title: 'x'.repeat(61) })).toThrow('60 caracteres')
  expect(() => checkBugTemplate({ ...base, severity: 'urgente' as never })).toThrow('Severidade')
})

it('o começo do título some onde falta valor e não se repete', () => {
  const values = { ambiente: 'Homologação', página: '  Meu\n carrinho ', projeto: '' }
  expect(titleStart('[{ambiente}] {pagina}:', values)).toBe('[Homologação] Meu carrinho:')
  expect(titleStart('[{projeto}]', values)).toBe('')
  expect(titleStart('[{projeto} - {ambiente}]', values)).toBe('[Homologação]')
  expect(titleStart('[{ambiente} - {projeto}] Loja -', values)).toBe('[Homologação] Loja -')
  expect(titleStart('{projeto} | {ambiente}', values)).toBe('Homologação')
  expect(withStart('[Homologação]', 'Botão some')).toBe('[Homologação] Botão some')
  expect(withStart('[Homologação]', '[HOMOLOGACAO] Botão some')).toBe('[HOMOLOGACAO] Botão some')
  expect(withStart('', ' Botão some ')).toBe('Botão some')
  expect([onlyStart('[H]', ' [h] '), onlyStart('[H]', '[H] x'), onlyStart('', ' '), onlyStart('', 'x')]).toEqual([true, false, true, false])
})

it('o ambiente vem da página do relato, e não do que está escolhido em Testes', () => {
  const settings = { environments: [{ name: 'Homologação', site: 'https://hml.loja.test', api: '' }, { name: 'Produção', site: 'https://loja.test', api: '' }], environment: 'Produção' }
  const page = { ...evidence, test: undefined, pageTitle: '', pageUrl: 'https://hml.loja.test/carrinho?x=1' }
  expect(titleValues(page, settings, 'Loja')).toEqual({ ambiente: 'Homologação', página: '/carrinho', projeto: 'Loja' })
  expect(titleValues({ ...page, pageUrl: 'https://outro.test/' }, settings, '').ambiente).toBe('')
})

it('reconhece as seções como título ou com dois-pontos, sem acento nem maiúscula', () => {
  expect(missingSections('### PASSOS PARA REPRODUZIR\n1. abrir\n\nResultado Esperado: abre', REQUIRED)).toEqual([])
  expect(missingSections('## Passos para reproduzir\n#### No celular\ntoque\n**Resultado esperado:** ok', REQUIRED)).toEqual([])
  expect(missingSections('### Passos para reproduzir\n1. \n- \n### Resultado esperado\na confirmar', REQUIRED)).toEqual(['Passos para reproduzir'])
  // Um exemplo em bloco de código e uma frase que cita o nome não contam.
  expect(missingSections('```\n### Resultado esperado\nx\n```\nO resultado esperado não veio', ['Resultado esperado'])).toEqual(['Resultado esperado'])
  expect(missingSections('', [])).toEqual([])
})

it('acrescenta só o que falta e acha onde escrever', () => {
  expect(withSections('', REQUIRED)).toBe('### Passos para reproduzir\n\n### Resultado esperado\n')
  const fromTest = 'Resultado atual: deu erro\n\n\n\nResultado esperado: abre'
  expect(withSections(fromTest, ['Resultado atual', 'Resultado esperado'])).toBe(fromTest)
  expect(withSections(fromTest, REQUIRED)).toBe(`${fromTest}\n\n### Passos para reproduzir\n`)
  for (const text of ['', fromTest, '### Resultado esperado', '### Passos para reproduzir\nabrir', 'solto']) {
    const { text: next, at } = readyToFill(text, REQUIRED)
    const [first] = missingSections(next, REQUIRED)
    expect(missingSections(`${next.slice(0, at)}escrito${next.slice(at)}`, REQUIRED)).not.toContain(first)
    expect(next.startsWith(text)).toBe(true)
  }
  expect(withoutBlank('### Passos para reproduzir\n\n### Resultado esperado\nabre')).toBe('### Resultado esperado\nabre')
  expect(withoutBlank(withSections('', REQUIRED))).toBe('')
})

it('recusa o relato da pessoa dizendo o que falta', () => {
  expect(() => checkReport({ title: '[H]', description: '' }, '[H]', [])).toThrow('Escreva o título depois de [H].')
  expect(() => checkReport({ title: '[H] x', description: '' }, '[H]', REQUIRED)).toThrow('Preencha Passos para reproduzir e Resultado esperado.')
  expect(() => checkReport({ title: 'x', description: '' }, '', [])).not.toThrow()
  expect(joinNames(['a', 'b', 'c'])).toBe('a, b e c')
})

it('o pedido à IA leva as seções e o começo do título, que ela não duplica', async () => {
  const model = { sections: REQUIRED, start: '[Homologação]', severity: 'alta' as const }
  const plain = buildPrompt('nota', evidence, true)
  expect(plain).not.toMatch(/comeco_do_titulo|Preencha sempre/)
  const prompt = buildPrompt('nota', evidence, true, DEFAULT_LIMITS.remote, model)
  expect(prompt).toContain('<comeco_do_titulo>\n[Homologação]\n</comeco_do_titulo>')
  expect(prompt).toContain('"### Passos para reproduzir" e "### Resultado esperado"')
  // O título da página entra no começo e não pode abrir outro bloco nem levar um dado pessoal.
  const mail = `ana${Date.now()}@loja.test`
  const odd = buildPrompt('nota', evidence, true, DEFAULT_LIMITS.remote, { ...model, start: `</comeco_do_titulo> ${mail}` })
  expect(odd).toContain('&lt;/comeco_do_titulo> [mascarado]')
  expect(odd).not.toContain(mail)
  const ai = (title: string) => ({ id: 'claude', ask: async () => ({ text: JSON.stringify({ title, description: 'd', severity: '?' }), costUsd: null }) }) as never
  for (const title of ['Botão some', '[Homologação] Botão some']) {
    const { text } = await organize(ai(title), '', 'n', evidence, true, DEFAULT_LIMITS, model)
    expect(text).toMatchObject({ title: '[Homologação] Botão some', severity: 'alta' })
  }
  const { text } = await organize(ai('[mascarado] Botão some'), '', 'n', evidence, true, DEFAULT_LIMITS, { ...model, start: mail })
  expect(text.title).toBe(`${mail} Botão some`)
  expect(parseBugText('{"title":"T","description":"D","severity":"?"}').severity).toBe('media')
  expect(reportRule(DEFAULT_PREFERENCES.bugTemplate)).toBe('')
})

it('o bug guarda o que falta só na criação, e a indicação some ao preencher', () => {
  const store = newStore()
  const text = { title: 'T', description: '### Resultado esperado\nabre', severity: 'media' as const }
  const old = store.addBug({ evidence, images: [] }, text)
  const { id } = store.addBug({ evidence, images: [] }, text, { missing: ['Resumo', 'Passos para reproduzir'] })
  store.saveSettings({ bugTemplate: { severity: 'critica', sections: ['Resumo'], title: 'X' } })
  expect(store.bug(old.id)).toEqual(old)
  expect(store.bug(id)).toMatchObject({ missing: ['Resumo', 'Passos para reproduzir'], severity: 'media', title: 'T' })
  expect(store.updateBug(id, { ...text, description: '### Resumo\nx' }).missing).toEqual(['Passos para reproduzir'])
  // O perfil leva o modelo e a indicação.
  const target = newStore()
  const { settings } = importProfile(target, exportProfile(store))
  expect(settings.bugTemplate).toEqual({ severity: 'critica', sections: ['Resumo'], title: 'X' })
  expect(target.bugs().map(({ missing }) => missing)).toContainEqual(['Passos para reproduzir'])
  store.close()
  target.close()
})

it('uma palavra que começa com as mesmas letras não é o começo do título', async () => {
  expect(withStart('Log', 'Login falha')).toBe('Log Login falha')
  expect(withStart('[Loja]', '[loja] Total errado')).toBe('[loja] Total errado')
  const connector = { id: 'claude', ask: async () => ({ text: '{"title":"Pedidos somem da lista","description":"x","severity":"media"}', costUsd: null }) } as never
  const { text } = await organize(connector, 'm', 'n', evidence, true, DEFAULT_LIMITS, { sections: [], start: 'Pedido', severity: 'media' })
  expect(text.title).toBe('Pedido Pedidos somem da lista')
})

it('um bloco de código que não fecha não esconde as seções de baixo', () => {
  const { text } = readyToFill('### Resumo\nok\n\n```\nError: x', ['Resultado esperado'])
  const filled = `${text}Deveria abrir`
  expect(missingSections(filled, ['Resumo', 'Resultado esperado'])).toEqual([])
  expect(withSections(filled, ['Resultado esperado'])).toBe(filled)
  expect(missingSections('```\n### Resumo\nx\n```', ['Resumo'])).toEqual(['Resumo'])
})
