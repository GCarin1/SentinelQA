import { BROWSER_LABEL, isOpenBrowser, type BrowserId } from './browsers'
import { NETWORKS, type NetworkCondition } from './preferences'

/** Condição de rede simulada, com os mesmos nomes em todas as telas. */
export const NETWORK_LABEL: Record<NetworkCondition, string> = { '': 'Internet normal', lenta: 'Internet lenta', '3g': '3G', 'sem-conexao': 'Sem conexão' }

/** Para emendar em uma frase, como "Chrome, com 3G". */
export const NETWORK_PHRASE: Record<NetworkCondition, string> = { '': '', lenta: 'com internet lenta', '3g': 'com 3G', 'sem-conexao': 'sem conexão' }

export const NETWORK_OPTIONS = (['', 'lenta', '3g', 'sem-conexao'] as const).map((value) => ({ value, label: NETWORK_LABEL[value] }))

/** Demora em ms e velocidade em bytes por segundo, no formato do Chromium: -1 é sem limite. */
export const NETWORK_SPEED: Record<NetworkCondition, { offline: boolean; latency: number; downloadThroughput: number; uploadThroughput: number }> = {
  '': { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 },
  lenta: { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 50_000 },
  '3g': { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 },
  'sem-conexao': { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 },
}

export const OFFLINE_NOTE = 'A condição Sem conexão está ligada.'

/** Só o Chromium limita a velocidade. A rede do navegador que a pessoa já tem aberto não é alterada. */
export const acceptsNetwork = (browser: BrowserId, network: NetworkCondition): boolean =>
  !network || (!isOpenBrowser(browser) && (network === 'sem-conexao' || !['firefox', 'webkit'].includes(browser)))

/** A rede que vale naquele navegador. Uma escolha que ele não aceita, ou que não existe, vira a normal. */
export const networkIn = (browser: BrowserId, network: NetworkCondition): NetworkCondition => (NETWORKS.includes(network) && acceptsNetwork(browser, network) ? network : '')

/** Por que a escolha voltou ao normal quando a pessoa trocou de navegador. */
export const networkRefused = (browser: BrowserId, network: NetworkCondition): string => `Rede voltou ao normal: o ${BROWSER_LABEL[browser]} não aceita ${network === '3g' ? '3G' : NETWORK_LABEL[network].toLowerCase()}.`
