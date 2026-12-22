import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { SecretId } from '../shared/connectors'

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

  private read(): Partial<Record<SecretId, string>> {
    if (!existsSync(this.file)) return {}
    try {
      const saved: unknown = JSON.parse(readFileSync(this.file, 'utf8'))
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
    } catch {
      return {} // Arquivo danificado: a pessoa informa a chave de novo.
    }
  }

  has(id: SecretId): boolean {
    return id in this.read()
  }

  get(id: SecretId): string | null {
    const saved = this.read()[id]
    if (!saved) return null
    try {
      return this.cipher.decryptString(Buffer.from(saved, 'base64'))
    } catch {
      throw new Error('A chave guardada não pode ser lida neste computador ou usuário. Informe a chave de novo.')
    }
  }

  /** Grava a chave, ou apaga quando o texto é vazio. */
  set(id: SecretId, key: string): void {
    const { [id]: _old, ...others } = this.read()
    // Uma chave copiada de uma página pode trazer quebras de linha e caracteres invisíveis.
    const text = key.replace(/[\s\u00ad\u200b-\u200f\u2060\ufeff]/g, '')
    if (/[^\x21-\x7e]/.test(text)) throw new Error('A chave tem caracteres que não fazem parte de uma chave. Copie de novo.')
    if (text && !this.cipher.isEncryptionAvailable()) {
      throw new Error('O sistema não oferece um cofre de credenciais, e a chave não será guardada sem criptografia.')
    }
    const next = text ? { ...others, [id]: this.cipher.encryptString(text).toString('base64') } : others
    writeFileSync(this.file, JSON.stringify(next), { mode: 0o600 })
  }
}
