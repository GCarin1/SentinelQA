import { expect, it } from 'vitest'
// @ts-expect-error script sem tipos, usado pelo workflow
import { parseCommit, renderNotes } from '../scripts/release.mjs'
import { readNotes, versionNotes, type PublishedRelease } from '../src/shared/notes'

const message = `feat(seguranca): analisa a segurança da página

O botão Segurança confere o que a página
já carregou:

- cabeçalhos de proteção e
  cookies.
- bibliotecas (com falhas).

Co-Authored-By: X <x@y.z>`
const commits = [message, 'fix: corrige a rede (de novo)', 'feat(versoes): mostra a árvore', 'docs: revisa o README', 'build: troca a máquina'].map((text) => parseCommit({ sha: 'abcdef1'.padEnd(40, '0'), message: text }))
const body: string = renderNotes({ version: '0.2.0', previous: 'v0.1.0', date: '23/12/2026', commits, files: [{ name: 'SentinelQA-Setup-0.2.0.exe', size: 1, sha256: 'f'.repeat(64) }] })

it('lê as notas que a release publica, sem commit, instalação nem hash', () => {
  expect(readNotes(body)).toEqual([
    {
      title: 'Novidades',
      items: [
        { area: 'Segurança', title: 'Analisa a segurança da página', text: 'O botão Segurança confere o que a página já carregou:\n\n- cabeçalhos de proteção e cookies.\n- bibliotecas (com falhas).' },
        { area: 'Versões', title: 'Mostra a árvore', text: '' },
      ],
    },
    { title: 'Correções', items: [{ area: '', title: 'Corrige a rede (de novo)', text: '' }] },
  ])
  // O GitHub devolve as quebras de linha como foram enviadas.
  expect(readNotes(body.replace(/\n/g, '\r\n'))).toEqual(readNotes(body))
  expect(readNotes('')).toEqual([])
})

const release = (version: string, patch: Partial<PublishedRelease> = {}): PublishedRelease => ({ tag_name: `v${version}`, draft: false, assets: [{ name: 'latest.yml' }], body, published_at: '2026-12-23T01:00:00Z', ...patch })
const list = [release('0.2.0-beta.9'), release('0.2.0-beta.10'), release('0.1.0'), release('0.1.1'), release('0.3.0', { draft: true }), release('0.2.0-beta.11', { assets: [] }), { ...release('x'), tag_name: 'teste' }]
const seen = (current: string, channel: Parameters<typeof versionNotes>[2]) => versionNotes(list, current, channel, () => 'latest.yml').map(({ version, fresh, current: own }) => `${version}${fresh ? ' nova' : ''}${own ? ' instalada' : ''}`)

it('mostra as versões que dá para baixar, a instalada e as anteriores, no canal da pessoa', () => {
  expect(seen('0.2.0-beta.9', '')).toEqual(['0.2.0-beta.10 nova', '0.2.0-beta.9 instalada', '0.1.1', '0.1.0'])
  expect(seen('0.1.0', '')).toEqual(['0.1.1 nova', '0.1.0 instalada'])
  // Quem saiu das versões de teste ainda vê as notas da que está instalada.
  expect(seen('0.2.0-beta.9', 'estavel')).toEqual(['0.2.0-beta.9 instalada', '0.1.1', '0.1.0'])
})

it('limita as anteriores, nunca as novas', () => {
  const many = Array.from({ length: 30 }, (_, index) => release(`1.${index}.0`))
  const found = versionNotes(many, '1.14.0', '', () => 'latest.yml')
  expect(found.filter(({ fresh }) => fresh)).toHaveLength(15)
  expect(found.filter(({ fresh }) => !fresh)).toHaveLength(10)
})
