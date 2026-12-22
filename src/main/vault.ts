import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { KeyId } from '../shared/connectors'

/** A criptografia do sistema operacional. No Windows, a DPAPI do usuário atual. */
export interface Cipher {
  isEncryptionAvailable(): boolean
  encryptString(text: string): Buffer
  decryptString(data: Buffer): string
}

/** Guarda as chaves de API em arquivo próprio, fora do banco, para que nunca acompanhem um perfil exportado. */
export class Vault {
  constructor(
    private file: string,
    private cipher: Cipher,
  ) {}

  private read(): Partial<Record<KeyId, string>> {
    if (!existsSync(this.file)) return {}
    try {
      return JSON.parse(readFileSync(this.file, 'utf8'))
    } catch {
      return {} // Arquivo danificado: a pessoa informa a chave de novo.
    }
  }

  has(id: KeyId): boolean {
    return id in this.read()
  }

  get(id: KeyId): string | null {
    const saved = this.read()[id]
    if (!saved) return null
    try {
      return this.cipher.decryptString(Buffer.from(saved, 'base64'))
    } catch {
      throw new Error('A chave guardada não pode ser lida neste computador ou usuário. Informe a chave de novo.')
    }
  }

  /** Grava a chave, ou apaga quando o texto é vazio. */
  set(id: KeyId, key: string): void {
    const { [id]: _old, ...others } = this.read()
    const text = key.trim()
    if (text && !this.cipher.isEncryptionAvailable()) {
      throw new Error('O sistema não oferece um cofre de credenciais, e a chave não será guardada sem criptografia.')
    }
    const next = text ? { ...others, [id]: this.cipher.encryptString(text).toString('base64') } : others
    writeFileSync(this.file, JSON.stringify(next), { mode: 0o600 })
  }
}
