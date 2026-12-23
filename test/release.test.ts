import { describe, expect, it } from 'vitest'
// @ts-expect-error script sem tipos, usado pelo workflow
import { lastStable, nextVersion, parseCommit, renderNotes } from '../scripts/release.mjs'

const commit = (message: string) => parseCommit({ sha: 'a'.repeat(40), message })
const plan = (tags: string[], messages: string[], channel: string, sinceLast = messages) =>
  nextVersion(tags, messages.map(commit), sinceLast.map(commit), channel)

describe('versão', () => {
  it('começa em 0.1.0-beta.1 e numera as betas seguintes', () => {
    expect(plan([], ['feat: a'], 'beta')).toBe('0.1.0-beta.1')
    expect(plan(['v0.1.0-beta.1', 'v0.1.0-beta.10'], ['feat: a', 'fix: b'], 'beta', ['fix: b'])).toBe('0.1.0-beta.11')
  })
  it('publica a estável e sobe conforme o tipo de mudança', () => {
    expect(plan(['v0.1.0-beta.1'], ['feat: a'], 'stable')).toBe('0.1.0')
    expect(plan(['v0.1.0'], ['fix: a'], 'stable')).toBe('0.1.1')
    expect(plan(['v0.1.0'], ['feat!: a'], 'stable')).toBe('0.2.0')
    expect(plan(['v1.4.2'], ['feat!: a'], 'stable')).toBe('2.0.0')
  })
  it('não publica quando nada muda para o usuário', () => {
    expect(plan(['v0.1.0'], ['docs: a', 'chore: b'], 'stable')).toBeNull()
    expect(plan(['v0.1.0-beta.1'], ['feat: a', 'docs: b'], 'beta', ['docs: b'])).toBeNull()
  })
  it('ordena versões por número, não por texto', () => {
    expect(lastStable(['v0.9.0', 'v0.10.0', 'v0.11.0-beta.1'])).toBe('v0.10.0')
  })
})

it('as notas trazem mudanças, instalação e SHA256', () => {
  const notes = renderNotes({
    version: '0.1.0-beta.1',
    previous: null,
    date: '22/12/2026',
    commits: [commit('feat(navegador): viewport livre\n\nDetalhe da mudança.\n\nCo-Authored-By: X <x@y.z>'), commit('fix: corrige a rede')],
    files: [{ name: 'SentinelQA-Setup-0.1.0-beta.1.exe', size: 1048576, sha256: 'f'.repeat(64) }],
  })
  for (const part of ['## Novidades', '**navegador:** viewport livre', 'Detalhe da mudança.', '## Correções', 'install.ps1 | iex', 'install.sh | SENTINELQA_CHANNEL=beta bash', 'SentinelQA-0.1.0-beta.1-mac-arm64.dmg', 'Abrir Mesmo Assim', 'não é aberto em um Mac com esse processador', 'f'.repeat(64)]) {
    expect(notes).toContain(part)
  }
  expect(notes).not.toContain('Co-Authored-By')
  // O que foi escondido depois não aparece como novidade.
  const hidden = parseCommit({ sha: 'b'.repeat(40), message: 'chore: esconde\n\nSem-Nota: aaaaaaa' })
  const files = [{ name: 'SentinelQA-Setup-0.1.0.exe', size: 1, sha256: 'f'.repeat(64) }]
  expect(renderNotes({ version: '0.1.0', previous: null, date: '22/12/2026', commits: [hidden, commit('feat: emulador')], files })).not.toContain('emulador')
})
