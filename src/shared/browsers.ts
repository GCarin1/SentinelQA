/** Os "abertos" são o navegador do dia a dia da pessoa, com o login dela. */
export type OpenBrowserId = 'edge-aberto' | 'chrome-aberto'
export type BrowserId = 'embutido' | 'chrome' | 'edge' | 'firefox' | 'webkit' | OpenBrowserId

export const BROWSER_LABEL: Record<BrowserId, string> = {
  embutido: 'Embutido',
  chrome: 'Chrome',
  edge: 'Edge',
  firefox: 'Firefox',
  webkit: 'WebKit (Safari)',
  'edge-aberto': 'Edge aberto',
  'chrome-aberto': 'Chrome aberto',
}

/** O navegador instalado por trás de cada um: atende os testes que exigem começar sem login. */
export const OPEN_BASE = {
  'edge-aberto': { id: 'edge', name: 'Edge', scheme: 'edge' },
  'chrome-aberto': { id: 'chrome', name: 'Chrome', scheme: 'chrome' },
} as const

export const isOpenBrowser = (id: BrowserId | null): id is OpenBrowserId => id === 'edge-aberto' || id === 'chrome-aberto'

/** Página do navegador em que a pessoa liga o acesso. */
export const inspectAddress = (id: OpenBrowserId) => `${OPEN_BASE[id].scheme}://inspect/#remote-debugging`

export type OpenBrowsersState = Record<OpenBrowserId, 'desligado' | 'aguardando' | 'ligado'>

/** Onde uma execução aconteceu: no navegador ou no aparelho. */
export const placeOf = ({ browser, device }: { browser: BrowserId | null; device?: string | undefined }): string => (browser ? BROWSER_LABEL[browser] : device || 'Celular')

export interface BrowserInfo {
  id: BrowserId
  label: string
  available: boolean
  /** Pode ser baixado pelo aplicativo quando não está disponível. */
  downloadable: boolean
}

/** Só o Chrome e o Edge instalados têm as políticas, os certificados e o login da empresa. */
export const keepsProfile = (id: BrowserId): id is 'chrome' | 'edge' => id === 'chrome' || id === 'edge'
