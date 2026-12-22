const LOOPBACK = /^(localhost|127\.[\d.]+|\[::1\])$/

/** Endereço válido e sem barra no fim. Com credencial, exige https, exceto para um servidor no próprio computador. */
export function secureBase(text: string, credential: boolean): string {
  const typed = text.trim()
  if (!URL.canParse(typed) || !/^https?:/i.test(typed)) throw new Error('O endereço do servidor não é válido. Comece com http:// ou https://.')
  const { protocol, hostname, username, password, search, hash, origin, pathname } = new URL(typed)
  if (username || password) throw new Error('Não coloque usuário nem senha no endereço do servidor.')
  if (credential && protocol !== 'https:' && !LOOPBACK.test(hostname)) {
    throw new Error('Use um endereço https: a chave não é enviada sem criptografia.')
  }
  if (search || hash) throw new Error('Use só o endereço do servidor, sem ? nem #.')
  // O endereço como o navegador o entende: "https:/site" e "https://site" são o mesmo servidor.
  return origin + pathname.replace(/\/+$/, '')
}

/** Aceita "empresa.atlassian.net" ou qualquer página do site e devolve só a origem. */
export function siteOrigin(text: string): string {
  const url = /^https?:/i.test(text.trim()) ? text.trim() : `https://${text.trim()}`
  return URL.canParse(url) ? new URL(url).origin : ''
}
