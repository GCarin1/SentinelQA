export type BrowserId = 'embutido' | 'chrome' | 'edge' | 'firefox' | 'webkit'

export const BROWSER_LABEL: Record<BrowserId, string> = {
  embutido: 'Embutido',
  chrome: 'Chrome',
  edge: 'Edge',
  firefox: 'Firefox',
  webkit: 'WebKit (Safari)',
}

export interface BrowserInfo {
  id: BrowserId
  label: string
  available: boolean
  /** Pode ser baixado pelo aplicativo quando não está disponível. */
  downloadable: boolean
}
