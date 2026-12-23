import type { TrackerId } from './trackers'

export type CliConnectorId = 'claude' | 'cursor'
export type ApiConnectorId = 'anthropic' | 'openai' | 'ollama' | 'lmstudio'
export type ConnectorId = CliConnectorId | ApiConnectorId | 'ide'
/** Conexões que usam uma chave guardada no cofre. */
export type KeyId = 'anthropic' | 'openai'
/** Tudo o que o cofre guarda: chaves de IA e das ferramentas de exportação. */
export type SecretId = KeyId | TrackerId
export const SECRET_IDS: SecretId[] = ['anthropic', 'openai', 'jira', 'businessmap']

export const CONNECTOR_NAME: Record<ConnectorId, string> = {
  claude: 'Claude',
  cursor: 'Cursor',
  anthropic: 'Anthropic',
  openai: 'OpenAI ou compatível',
  ollama: 'Ollama',
  lmstudio: 'LM Studio',
  ide: 'IDE',
}

export const CONNECTOR_GROUPS: { title: string; hint: string; ids: Exclude<ConnectorId, 'ide'>[] }[] = [
  {
    title: 'Assinatura, pelo terminal',
    hint: 'Usa, sem abrir janela, o programa oficial instalado no computador, com a conta em que você já entrou. O SentinelQA nunca lê o seu login.',
    ids: ['claude', 'cursor'],
  },
  {
    title: 'Chave de API',
    hint: 'Cobrada por uso pelo provedor. A chave fica criptografada pelo sistema operacional e não aparece de novo na tela.',
    ids: ['anthropic', 'openai'],
  },
  {
    title: 'Modelo local',
    hint: 'O modelo roda no endereço informado. Com o endereço padrão, nada sai deste computador.',
    ids: ['ollama', 'lmstudio'],
  },
]

/** Roda no computador ou na rede da pessoa, sem cobrança por uso. */
export const isLocal = (id: ConnectorId): boolean => id === 'ollama' || id === 'lmstudio'

export const needsKey = (id: ConnectorId): id is KeyId => id === 'anthropic' || id === 'openai'
/** Conexões em que o endereço do servidor pode mudar. */
export const hasEndpoint = (id: ConnectorId): id is Exclude<ApiConnectorId, 'anthropic'> =>
  id === 'openai' || id === 'ollama' || id === 'lmstudio'

export const DEFAULT_ENDPOINTS: Record<ApiConnectorId, string> = {
  anthropic: 'https://api.anthropic.com',
  openai: 'https://api.openai.com/v1',
  ollama: 'http://127.0.0.1:11434',
  lmstudio: 'http://127.0.0.1:1234/v1',
}
