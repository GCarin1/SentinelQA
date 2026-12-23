import { expect, it } from 'vitest'
import { compareVersions, newestVersion, updateFile, type Release } from '../src/shared/version'

const release = (version: string, patch: Partial<Release> = {}): Release => ({ tag_name: `v${version}`, draft: false, assets: [{ name: 'latest.yml' }], ...patch })
const beta = (n: number) => `0.1.0-beta.${n}`

it('acha a versão mais nova na ordem em que o GitHub devolve a lista', () => {
  // Ordem real do repositório: por texto, beta.9 vem antes de beta.13.
  const list = [9, 8, 7, 6, 5, 4, 3, 2, 13, 12, 11, 10, 1].map((n) => release(beta(n)))
  expect(newestVersion(list, beta(9), '')).toBe(beta(13))
  expect(newestVersion(list.toReversed(), beta(12), '')).toBe(beta(13))
  expect(newestVersion(list, beta(13), '')).toBeNull()
})

it('só oferece versão de teste a quem usa uma ou escolheu recebê-las', () => {
  const list = [release('0.2.0-beta.1'), release('0.1.1'), release('0.1.0')]
  expect(newestVersion(list, '0.1.0', '')).toBe('0.1.1')
  expect(newestVersion(list, '0.1.0', 'beta')).toBe('0.2.0-beta.1')
  expect(newestVersion(list, '0.1.0-beta.3', '')).toBe('0.2.0-beta.1')
  expect(newestVersion(list, '0.1.0-beta.3', 'estavel')).toBe('0.1.1')
  // Trocar para só as estáveis não volta para uma versão anterior.
  expect(newestVersion(list, '0.2.0-beta.1', 'estavel')).toBeNull()
})

it('ignora rascunho, release sem instalador e etiqueta que não é versão', () => {
  const list = [release('0.3.0', { draft: true }), release('0.2.0', { assets: [] }), { ...release('x'), tag_name: 'teste' }, release('0.1.1')]
  expect(newestVersion(list, '0.1.0', 'beta')).toBe('0.1.1')
})

it('no Mac, só oferece a versão que tem o pacote deste processador', () => {
  const both = { assets: [{ name: 'latest.yml' }, { name: 'SentinelQA-0.2.0-mac-arm64.zip' }] }
  const list = [release('0.3.0'), release('0.2.0', both), release('0.1.1')]
  expect(newestVersion(list, '0.1.0', '', updateFile('darwin', 'arm64'))).toBe('0.2.0')
  expect(newestVersion(list, '0.1.0', '', updateFile('darwin', 'x64'))).toBeNull()
  expect(newestVersion(list, '0.1.0', '', updateFile('win32', 'x64'))).toBe('0.3.0')
})

it('compara pelos números, com a estável depois dos betas dela', () => {
  const ordered = ['0.1.0-alpha', '0.1.0-beta', beta(2), beta(10), '0.1.0', '0.2.0-beta.1', '0.10.0']
  expect(ordered.toReversed().sort(compareVersions)).toEqual(ordered)
})
