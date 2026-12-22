import Anthropic from '@anthropic-ai/sdk'
import { CONNECTOR_NAME, type ApiConnectorId, type KeyId } from '../../shared/connectors'
import type { ConnectorStatus, ModelOption } from '../../shared/types'
import { secureBase } from '../http'
import type { Answer, Connector } from './connectors'

const STATUS_TIMEOUT = 10_000
const API_TIMEOUT = 180_000
/** Um modelo local pode precisar ser carregado e responder sem placa de vídeo. */
const LOCAL_TIMEOUT = 600_000
const MAX_TOKENS = 32_000

export interface ApiAccess {
  key(id: KeyId): string | null
  endpoint(id: ApiConnectorId): string
  fetch: (url: string, init?: RequestInit) => Promise<Response>
}

type Json = Record<string, unknown>
const option = (id: unknown, label: unknown = id): ModelOption => ({ id: String(id), label: String(label) })
const limit = (ms: number, signal?: AbortSignal) => AbortSignal.any([AbortSignal.timeout(ms), ...(signal ? [signal] : [])])

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

/** Algo respondeu, mas não é o servidor esperado. */
class WrongServer extends Error {
  constructor() {
    super('O servidor não respondeu no formato esperado. Confira o endereço.')
  }
}

export function createApiConnectors(access: ApiAccess): Record<ApiConnectorId, Connector> {
  const base = (id: ApiConnectorId, key: string | null) => secureBase(access.endpoint(id), key !== null)

  const request = async (id: ApiConnectorId, path: string, signal: AbortSignal, body?: unknown): Promise<Json> => {
    const key = id === 'openai' ? access.key('openai') : null
    const response = await access.fetch(base(id, key) + path, {
      method: body ? 'POST' : 'GET',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: 'error',
      signal,
    })
    const text = await response.text()
    let json: Json = {}
    try {
      json = JSON.parse(text)
    } catch {
      if (response.ok) throw new WrongServer()
    }
    if (!response.ok) {
      const error = json['error'] as Json | string | undefined
      const reason = typeof error === 'string' ? error : String(error?.['message'] ?? (text || response.statusText))
      throw new HttpError(response.status, withoutKey(id, reason).slice(0, 400))
    }
    return json
  }

  const list = (value: unknown): Json[] => {
    if (!Array.isArray(value)) throw new WrongServer()
    return value as Json[]
  }

  /** Um servidor pode repetir a chave na mensagem de erro, e ela não volta à tela. */
  const withoutKey = (id: ApiConnectorId, text: string): string => {
    if (id !== 'openai' && id !== 'anthropic') return text
    let key: string | null = null
    try {
      key = access.key(id)
    } catch {
      // Uma chave que não pode ser lida também não foi enviada.
    }
    return key ? text.replaceAll(key, '[chave]') : text
  }

  /** Traduz falha de rede, espera longa e interrupção em um motivo que a pessoa possa resolver. */
  const explain = (id: ApiConnectorId, error: unknown, signal?: AbortSignal): Error => {
    if (signal?.aborted) return new Error('Execução interrompida.')
    const { name } = error as Error
    const message = withoutKey(id, (error as Error).message)
    const status = (error as { status?: number }).status
    if (status === 401) return new Error(`${CONNECTOR_NAME[id]} recusou a chave de API. Confira em Configurações.`)
    if (status) return new Error(`${CONNECTOR_NAME[id]} não respondeu: ${message}`)
    if (name === 'TimeoutError' || name === 'AbortError' || error instanceof Anthropic.APIUserAbortError) {
      return new Error('A IA demorou demais para responder. Tente de novo ou escolha outro modelo.')
    }
    if (error instanceof TypeError || error instanceof Anthropic.APIConnectionError || /net::ERR|fetch failed/.test(message)) {
      return new Error(`Não foi possível conectar a ${access.endpoint(id)}.`)
    }
    return error as Error
  }

  const connector = (
    id: ApiConnectorId,
    models: (signal: AbortSignal) => Promise<ModelOption[]>,
    ask: (prompt: string, model: string, signal: AbortSignal) => Promise<Answer>,
  ): Connector => {
    const local = id === 'ollama' || id === 'lmstudio'
    const name = CONNECTOR_NAME[id]
    return {
      id,
      name,
      async status(): Promise<ConnectorStatus> {
        const common = { id, name, models: [] as ModelOption[] }
        try {
          // O endereço padrão da OpenAI exige chave. Um servidor compatível pode não exigir.
          const missing = (id === 'anthropic' || (id === 'openai' && /\/\/api\.openai\.com/.test(access.endpoint(id)))) && !access.key(id)
          if (missing) return { ...common, state: 'sem-chave', detail: 'Informe a chave de API para usar esta conexão.' }
          const found = await models(AbortSignal.timeout(STATUS_TIMEOUT))
          if (!found.length) return { ...common, state: 'incompativel', detail: local ? `Baixe um modelo no ${name} primeiro.` : 'Nenhum modelo disponível.' }
          return { ...common, state: 'pronto', detail: local ? 'Servidor local encontrado.' : 'Servidor conectado.', models: found }
        } catch (error) {
          const offline = local && !(error instanceof HttpError || error instanceof WrongServer)
          return {
            ...common,
            state: (error as { status?: number }).status === 401 ? 'sem-chave' : offline ? 'desligado' : 'incompativel',
            detail: offline ? `Abra o ${name} e ligue o servidor local. ${explain(id, error).message}` : explain(id, error).message,
          }
        }
      },
      async ask(prompt, model, signal) {
        if (!model) throw new Error(`Escolha o modelo de ${name} em Configurações.`)
        try {
          const answer = await ask(prompt, model, limit(local ? LOCAL_TIMEOUT : API_TIMEOUT, signal))
          // Modelos que raciocinam no próprio texto devolvem o raciocínio antes da resposta.
          const text = answer.text.replace(/<think>[\s\S]*?<\/think>/g, '').trim()
          if (!text) throw new Error(`${name} devolveu uma resposta vazia.`)
          return { ...answer, text }
        } catch (error) {
          throw explain(id, error, signal)
        }
      },
    }
  }

  const anthropic = () => {
    const apiKey = access.key('anthropic')
    if (!apiKey) throw new Error('Informe a chave de API da Anthropic em Configurações.')
    // Endereço e credencial explícitos: variáveis de ambiente da máquina não mudam o destino nem a conta.
    return new Anthropic({ apiKey, authToken: null, baseURL: base('anthropic', apiKey), fetch: (url, init) => access.fetch(String(url), { ...(init as RequestInit), redirect: 'error' }) })
  }

  const chat =
    (id: 'openai' | 'lmstudio') =>
    async (prompt: string, model: string, signal: AbortSignal): Promise<Answer> => {
      const json = await request(id, '/chat/completions', signal, { model, messages: [{ role: 'user', content: prompt }] })
      const choice = list(json['choices'])[0]
      if (choice?.['finish_reason'] === 'length') throw new Error('A resposta passou do limite do modelo. Aumente o contexto dele ou escolha outro.')
      return { text: String((choice?.['message'] as Json | undefined)?.['content'] ?? ''), costUsd: null }
    }

  const openaiModels = (id: 'openai' | 'lmstudio') => async (signal: AbortSignal) =>
    list((await request(id, '/models', signal))['data'])
      .map((model) => option(model['id']))
      // A lista mistura modelos que não conversam por texto.
      .filter((model) => !/embed|whisper|tts|dall-e|image|moderation|realtime|audio|transcribe|sora|davinci|babbage/i.test(model.id))
      .sort((a, b) => a.id.localeCompare(b.id))

  return {
    anthropic: connector(
      'anthropic',
      async (signal) => {
        const models: ModelOption[] = []
        for await (const model of anthropic().models.list({ limit: 100 }, { signal })) models.push(option(model.id, model.display_name))
        return models
      },
      async (prompt, model, signal) => {
        const message = await anthropic()
          .beta.messages.stream(
            {
              model,
              max_tokens: MAX_TOKENS,
              messages: [{ role: 'user', content: prompt }],
              // Se o modelo recusar o pedido por engano, a API tenta o substituto recomendado.
              betas: ['server-side-fallback-2026-07-01'],
              fallbacks: 'default',
            },
            { signal },
          )
          .finalMessage()
        if (message.stop_reason === 'refusal') throw new Error('O modelo recusou este pedido. Reescreva ou escolha outro modelo.')
        if (message.stop_reason === 'max_tokens') throw new Error('A resposta passou do limite de tamanho. Divida o pedido.')
        const text = message.content.map((block) => (block.type === 'text' ? block.text : '')).join('')
        return { text, costUsd: null }
      },
    ),
    openai: connector('openai', openaiModels('openai'), chat('openai')),
    ollama: connector(
      'ollama',
      async (signal) => list((await request('ollama', '/api/tags', signal))['models']).map((model) => option(model['name'])),
      async (prompt, model, signal) => {
        // O contexto padrão do Ollama é curto e ele corta o pedido em silêncio: reserva espaço para tudo.
        const needed = Math.ceil(prompt.length / 3) + 4096
        const num_ctx = Math.max(8192, 2 ** Math.ceil(Math.log2(needed)))
        const json = await request('ollama', '/api/chat', signal, {
          model,
          messages: [{ role: 'user', content: prompt }],
          stream: false,
          options: { num_ctx },
        })
        if (json['done_reason'] === 'length') throw new Error('A resposta passou do limite do modelo. Escolha um modelo com contexto maior.')
        return { text: String((json['message'] as Json | undefined)?.['content'] ?? ''), costUsd: null }
      },
    ),
    lmstudio: connector('lmstudio', openaiModels('lmstudio'), chat('lmstudio')),
  }
}
