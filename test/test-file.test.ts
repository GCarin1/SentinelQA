import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { expect, it } from 'vitest'
import { writeTestFile } from '../src/main/browsers/upload'
import { checkSteps } from '../src/shared/editing'
import { resolveSteps } from '../src/shared/data'
import type { LeafStep, Step } from '../src/shared/steps'

const send = (patch: object = {}): LeafStep => ({ action: 'enviar-arquivo', target: { label: 'Anexar', selectors: ['#a'] }, name: 'nota.pdf', size: 0, ...patch })
const open: Step = { action: 'abrir', url: 'https://app.test/' }

it('gera o arquivo com o nome, o tipo e o tamanho pedidos', () => {
  const read = (file: { name: string; size: number; content?: string }) => {
    const path = writeTestFile(file)
    expect(basename(path)).toBe(file.name)
    return readFileSync(path)
  }
  expect(read({ name: 'nota.PDF', size: 0 }).toString('latin1')).toMatch(/^%PDF-1\.4[^]*%%EOF\n$/)
  expect(read({ name: 'foto.png', size: 5 })).toHaveLength(5120)
  expect(read({ name: 'foto.png', size: 5 }).subarray(1, 4).toString()).toBe('PNG')
  expect(read({ name: 'lista.csv', size: 0, content: 'nome;ação' }).toString()).toBe('nome;ação')
  expect(() => writeTestFile({ name: '../x.pdf', size: 0 })).toThrow('não pode se chamar')
})

it('confere o nome e o tamanho ao salvar, e aceita um dado no nome e no texto', () => {
  for (const name of ['', 'a/b.pdf', 'c:\\x.pdf', '..']) expect(() => checkSteps([open, send({ name })])).toThrow('Passo 2: informe o nome do arquivo')
  for (const size of [-1, NaN, 60_000]) expect(() => checkSteps([open, send({ size })])).toThrow('Passo 2: o tamanho do arquivo')
  const steps = checkSteps([open, send({ name: '<cliente>.csv', content: 'nome\n<cliente>' })]) as LeafStep[]
  const [ready] = resolveSteps({ steps, examples: { columns: ['cliente'], rows: [['Ana']] } }, [], '')
  expect(ready![1]).toMatchObject({ name: 'Ana.csv', content: 'nome\nAna' })
})
