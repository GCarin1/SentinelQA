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

/** Só o Chrome e o Edge instalados têm as políticas, os certificados e o login da empresa. */
export const keepsProfile = (id: BrowserId): id is 'chrome' | 'edge' => id === 'chrome' || id === 'edge'
