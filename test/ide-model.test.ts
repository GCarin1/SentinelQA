import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { writeIdeAgent } from '../src/main/ide/agent-file'
import { createIdeConnector } from '../src/main/ide/connector'
import type { IdeDesk } from '../src/main/ide/desk'
import { checkIdeModel, idePrompt, NO_IDE_MODEL, type IdeModel } from '../src/shared/ide-model'

let home: string
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'ide-modelo-'))
  for (const name of ['HOME', 'USERPROFILE']) vi.stubEnv(name, home)
  vi.stubEnv('COPILOT_HOME', undefined)
})
afterEach(() => vi.unstubAllEnvs())
const choice = (patch: Partial<IdeModel>): IdeModel => ({ ...NO_IDE_MODEL, ...patch })
const read = (...path: string[]) => readFileSync(join(home, ...path), 'utf8')

it('grava o agente no formato de cada IDE', () => {
  writeIdeAgent('cursor', choice({ model: 'claude-opus-5', effort: 'high', context: '300k' }))
  expect(read('.cursor', 'agents', 'sentinelqa.md')).toMatch(/^---\nname: sentinelqa\ndescription: .+\nmodel: "claude-opus-5\[effort=high,context=300k\]"\n---\n/)
  writeIdeAgent('claude', choice({ model: 'opus', effort: 'xhigh' }))
  expect(read('.claude', 'agents', 'sentinelqa.md')).toContain('model: "opus"\neffort: xhigh\ntools: mcp__sentinelqa__esperar_pedido, mcp__sentinelqa__responder_pedido')
  writeIdeAgent('vscode', choice({ model: 'Modelo X (copilot)', effort: 'low' }))
  expect(read('.copilot', 'agents', 'sentinelqa.agent.md')).toContain(`model: "Modelo X (copilot)"\nreasoning-effort: low\ntools: ['sentinelqa/*']`)
})

it('voltar ao modelo do chat apaga o agente, e o de outra pessoa nunca é tocado', () => {
  const file = join(home, '.cursor', 'agents', 'sentinelqa.md')
  writeIdeAgent('cursor', choice({ model: 'a' }))
  writeIdeAgent('cursor', NO_IDE_MODEL)
  expect(existsSync(file)).toBe(false)
  mkdirSync(join(home, '.cursor', 'agents'), { recursive: true })
  writeFileSync(file, 'meu agente')
  expect(() => writeIdeAgent('cursor', choice({ model: 'a' }))).toThrow('não foi criado pelo SentinelQA')
  writeIdeAgent('cursor', NO_IDE_MODEL)
  expect(readFileSync(file, 'utf8')).toBe('meu agente')
  expect(() => writeIdeAgent('outra', choice({ model: 'a' }))).toThrow('escolha no chat')
})

it('recusa um valor que quebraria o arquivo, e sem modelo não há esforço', () => {
  for (const model of ['a\nb: c', 'a"b', 'x[effort=high]']) expect(() => checkIdeModel(choice({ model }))).toThrow('não aceita')
  expect(() => checkIdeModel(choice({ model: 'a', context: 'muito' }))).toThrow('300k')
  expect(() => checkIdeModel(choice({ priceIn: NaN }))).toThrow('Preço')
  expect(checkIdeModel(choice({ effort: 'high', context: '1m' }))).toEqual(NO_IDE_MODEL)
})

it('o texto do chat só chama o agente quando há um modelo escolhido', () => {
  expect(idePrompt('cursor')).toMatch(/^Use as ferramentas/)
  expect(idePrompt('cursor', choice({ model: 'a' }))).toMatch(/^\/sentinelqa Use o agente sentinelqa/)
  expect(idePrompt('claude', choice({ model: 'a' }))).toMatch(/^Use o agente sentinelqa.+esperar_pedido/)
})

it('estima o consumo pelo texto trocado, e o custo só com os preços', async () => {
  const desk = { state: { online: ['cursor'] }, ask: async () => 'r'.repeat(400) } as unknown as IdeDesk
  const ask = (wanted: IdeModel) => createIdeConnector(desk, async () => [], () => wanted).ask('p'.repeat(4000), 'cursor')
  expect(await ask(NO_IDE_MODEL)).toMatchObject({ costUsd: null, estimatedTokens: 1468, model: 'Cursor, modelo do chat' })
  const { costUsd, model } = await ask(choice({ model: 'm', effort: 'high', priceIn: 4, priceOut: 20 }))
  expect(costUsd).toBeCloseTo(0.008016)
  expect(model).toBe('Cursor, m, esforço alto')
})
