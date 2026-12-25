import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { Vault } from '../src/main/vault'

const cipher = {
  isEncryptionAvailable: () => true,
  encryptString: (text: string) => Buffer.from(text).reverse() as Buffer,
  decryptString: (data: Buffer) => Buffer.from(data).reverse().toString(),
}

it('uma gravação interrompida não apaga as chaves que já estavam guardadas', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sentinel-cofre-'))
  const file = join(dir, 'chaves')
  const vault = new Vault(file, cipher)
  vault.set('anthropic', 'chave-um')
  const before = readFileSync(file)
  // Sem poder gravar o arquivo novo, como em um disco cheio.
  mkdirSync(`${file}.nova`)
  expect(() => vault.set('openai', 'chave-dois')).toThrow()
  expect(readFileSync(file)).toEqual(before)
  rmSync(`${file}.nova`, { recursive: true })
  vault.set('openai', 'chave-dois')
  expect([vault.get('anthropic'), vault.get('openai')]).toEqual(['chave-um', 'chave-dois'])
  expect(readdirSync(dir)).toEqual(['chaves'])
})
