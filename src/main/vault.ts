import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import type { SecretId } from '../shared/connectors'

/** A criptografia do sistema operacional. No Windows, a DPAPI do usuário atual; no Mac, as Chaves. */
export interface Cipher {
  isEncryptionAvailable(): boolean
  encryptString(text: string): Buffer
  decryptString(data: Buffer): string
}

/** A autoridade das chamadas de aplicativo não é uma chave de API: não aparece nas telas nem aceita troca pela pessoa. */
type VaultId = SecretId | 'aplicativo'

/** Guarda as chaves de API em arquivo próprio, fora do banco, para que nunca acompanhem um perfil exportado. */
export class Vault {
  constructor(
    private file: string,
    private cipher: Cipher,
  ) {}

  private read(): Partial<Record<VaultId, string>> {
    if (!existsSync(this.file)) return {}
    try {
      const saved: unknown = JSON.parse(readFileSync(this.file, 'utf8'))
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
    } catch {
      return {} // Arquivo danificado: a pessoa informa a chave de novo.
    }
  }

  has(id: VaultId): boolean {
    return id in this.read()
  }

  get(id: VaultId): string | null {
    const saved = this.read()[id]
    if (!saved) return null
    try {
      return this.cipher.decryptString(Buffer.from(saved, 'base64'))
    } catch {
      throw new Error('A chave guardada não pode ser lida neste computador ou usuário. Informe a chave de novo.')
    }
  }

  /** Grava a chave, ou apaga quando o texto é vazio. */
  set(id: VaultId, key: string): void {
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

/** Guarda, com a mesma criptografia, as senhas dos dados de um projeto. Elas nunca vão para a pasta dele. */
export class ProjectSecrets {
  /** Null enquanto o arquivo existe e não pôde ser lido. */
  private values: Record<string, string> | null = null

  constructor(
    private file: string,
    private cipher: Cipher,
  ) {}

  /** Os valores de um projeto só. */
  of(project: string): { get(key: string): string; set(key: string, value: string): void } {
    const full = (key: string) => `${project}/${key}`
    return {
      get: (key) => this.load()?.[full(key)] ?? '',
      set: (key, value) => {
        const known = this.load()
        const { [full(key)]: _old, ...others } = known ?? {}
        const next = value ? { ...others, [full(key)]: value } : others
        if (!value && known && !(full(key) in known) && !this.cipher.isEncryptionAvailable()) return
        this.save(next, known !== null)
      },
    }
  }

  /** Onde está cada senha, sem o valor. Null quando o cofre não pôde ser lido. */
  keys(): string[] | null {
    const known = this.load()
    return known && Object.keys(known)
  }

  remove(keys: string[]): void {
    const known = this.load()
    if (!known) throw new Error('O cofre deste computador não pôde ser lido. Nada foi apagado.')
    this.save(Object.fromEntries(Object.entries(known).filter(([key]) => !keys.includes(key))), true)
  }

  private save(next: Record<string, string>, readable: boolean): void {
    if (!this.cipher.isEncryptionAvailable()) throw new Error('O sistema não oferece um cofre de credenciais, e a senha não será guardada sem criptografia.')
    const text = this.cipher.encryptString(JSON.stringify(next))
    // O que não pôde ser lido pode ser de outra pessoa ou computador: fica ao lado, em vez de ser apagado.
    if (!readable) renameSync(this.file, `${this.file}-${Date.now()}`)
    writeFileSync(this.file, text, { mode: 0o600 })
    this.values = next
  }

  private load(): Record<string, string> | null {
    if (this.values) return this.values
    if (!existsSync(this.file)) return (this.values = {})
    try {
      const saved: unknown = JSON.parse(this.cipher.decryptString(readFileSync(this.file)))
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) this.values = saved as Record<string, string>
    } catch {
      // Tenta de novo na próxima vez: o cofre do sistema pode ainda não ter aberto.
    }
    return this.values
  }
}
