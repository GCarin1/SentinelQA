import type { Cookie } from 'electron'
import type { BrowserContextOptions } from 'playwright-core'

type State = Exclude<NonNullable<BrowserContextOptions['storageState']>, string>

/** Sessão do navegador embutido, levada na memória para um navegador externo. Nunca vai para disco nem para a IA. */
export interface Login {
  cookies: State['cookies']
  /** Armazenamento local da página aberta no embutido. */
  origins: State['origins']
}

export function toLogin(cookies: Cookie[], url: string, storage: Record<string, string>): Login {
  const items = Object.entries(storage).map(([name, value]) => ({ name, value }))
  return {
    cookies: cookies.map(({ name, value, domain, path, expirationDate, httpOnly, secure, sameSite }) => ({
      name,
      value,
      domain: domain ?? '',
      path: path ?? '/',
      expires: expirationDate ?? -1,
      httpOnly: httpOnly ?? false,
      secure: secure ?? false,
      // O navegador recusa SameSite=None sem conexão segura.
      sameSite: sameSite === 'strict' ? 'Strict' : sameSite === 'no_restriction' && secure ? 'None' : 'Lax',
    })),
    origins: items.length && URL.canParse(url) ? [{ origin: new URL(url).origin, localStorage: items }] : [],
  }
}
