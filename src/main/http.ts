const LOOPBACK = /^(localhost|127\.[\d.]+|\[::1\])$/

/** Endereço válido e sem barra no fim. Com credencial, exige https, exceto para um servidor no próprio computador. */
export function secureBase(text: string, credential: boolean): string {
  const base = text.trim().replace(/\/+$/, '')
  if (!URL.canParse(base) || !/^https?:/.test(base)) throw new Error('O endereço do servidor não é válido.')
  const { protocol, hostname, username, password } = new URL(base)
  if (username || password) throw new Error('Não coloque usuário nem senha no endereço do servidor.')
  if (credential && protocol !== 'https:' && !LOOPBACK.test(hostname)) {
    throw new Error('Use um endereço https: a chave não é enviada sem criptografia.')
  }
  return base
}

/** Aceita "empresa.atlassian.net" ou qualquer página do site e devolve só a origem. */
export function siteOrigin(text: string): string {
  const url = /^https?:\/\//.test(text.trim()) ? text.trim() : `https://${text.trim()}`
  return URL.canParse(url) ? new URL(url).origin : ''
}
