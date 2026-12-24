import { Server } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { Environment } from '../../shared/environments'
import type { EnvironmentColor, NetworkCondition } from '../../shared/preferences'

/** Valor de `--env` para o que segue a cor do ambiente. */
export const environmentStyle = (color: EnvironmentColor) => ({ '--env': `var(--env-${color})` }) as CSSProperties

/** Faixa que diz em que ambiente a pessoa está. */
export function EnvironmentBand({ color, text }: { color: EnvironmentColor; text: string }) {
  return (
    <div className="env-band" role="note" aria-label="Ambiente" style={environmentStyle(color)}>
      <Server size={14} aria-hidden />
      <span title={text}>{text}</span>
    </div>
  )
}

const NETWORK: Record<Exclude<NetworkCondition, ''>, string> = { '3g': 'com 3G', lenta: 'com internet lenta', 'sem-conexao': 'sem conexão' }

/** Onde e como os testes rodam. Sem um ambiente com cor e com a internet normal, não há faixa. */
export function RunBand({ environments, environment, network, running }: { environments: Environment[]; environment: string; network: NetworkCondition; running: boolean }) {
  const found = environments.find(({ name }) => name === environment)
  const place = found?.color ? `em ${found.name}` : ''
  const how = network ? NETWORK[network] : ''
  if (!place && !how) return null
  return <EnvironmentBand color={found?.color ?? 'cinza'} text={`${running ? 'Executando' : 'Os testes rodam'} ${[place, how].filter(Boolean).join(', ')}`} />
}
