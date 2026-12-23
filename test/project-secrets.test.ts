import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { ProjectSecrets } from '../src/main/vault'

const file = () => join(mkdtempSync(join(tmpdir(), 'cofre-')), 'senhas')
const cipher = (state = { ready: true }) => ({
  state,
  isEncryptionAvailable: () => state.ready,
  encryptString: (text: string) => Buffer.from(text).reverse(),
  decryptString: (data: Buffer) => {
    if (!state.ready) throw new Error('fechado')
    return Buffer.from(data).reverse().toString()
  },
})

it('um cofre que ainda não abriu é lido de novo, sem perder os valores', () => {
  const path = file()
  new ProjectSecrets(path, cipher()).of('p').set('/A', 'um')
  const late = cipher({ ready: false })
  const secrets = new ProjectSecrets(path, late).of('p')
  expect(secrets.get('/A')).toBe('')
  expect(() => secrets.set('/B', 'dois')).toThrow('cofre')
  late.state.ready = true
  secrets.set('/B', 'dois')
  const again = new ProjectSecrets(path, cipher())
  expect([again.of('p').get('/A'), again.of('p').get('/B'), again.of('outro').get('/A')]).toEqual(['um', 'dois', ''])
})

it('valores que não podem ser lidos ficam guardados ao lado', () => {
  const path = file()
  new ProjectSecrets(path, cipher()).of('p').set('/A', 'um')
  const before = readFileSync(path)
  const other = { ...cipher(), decryptString: () => { throw new Error('outro usuário') } }
  new ProjectSecrets(path, other).of('p').set('/B', 'dois')
  const names = readdirSync(join(path, '..'))
  expect(names).toHaveLength(2)
  expect(readFileSync(join(path, '..', names.find((name) => name !== 'senhas')!))).toEqual(before)
})
