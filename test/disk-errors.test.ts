import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { readable } from '../src/main/disk-errors'

const caught = (work: () => unknown) => {
  try {
    work()
  } catch (error) {
    return error
  }
}
it('um erro de disco chega em português, com o caminho', () => {
  expect((readable(caught(() => readFileSync('/nao/existe'))) as Error).message).toBe('Não foi encontrado o caminho /nao/existe')
  expect((readable(caught(() => mkdirSync('/dev/null/pasta'))) as Error).message).toContain('/dev/null/pasta')
  expect((readable(Object.assign(new Error('ENOSPC: no space left'), { code: 'ENOSPC' })) as Error).message).toContain('disco está cheio')
})
it('os outros erros não mudam', () => {
  const own = new Error('Escolha uma linguagem da lista.')
  expect(readable(own)).toBe(own)
  expect(readable('texto')).toBe('texto')
  const { error } = spawnSync('programa-que-nao-existe')
  expect(readable(error)).toBe(error)
})
