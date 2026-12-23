export type BrowserId = 'embutido' | 'chrome' | 'edge' | 'firefox' | 'webkit'

export const BROWSER_LABEL: Record<BrowserId, string> = {
  embutido: 'Embutido',
  chrome: 'Chrome',
  edge: 'Edge',
  firefox: 'Firefox',
  webkit: 'WebKit (Safari)',
}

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
