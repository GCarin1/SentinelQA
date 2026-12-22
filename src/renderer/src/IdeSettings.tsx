import { Plug } from 'lucide-react'
import { useEffect, useState } from 'react'
import { IDE_CLIENTS, ideName, type IdeClientStatus } from '../../shared/ide'
import type { Settings } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { useIde } from './ideState'
import { Badge, type Tone } from './ui/Badge'

const STATE: Record<IdeClientStatus['state'], [string, Tone]> = {
  conectado: ['Conectado', 'ok'],
  disponivel: ['Não conectado', 'destaque'],
  'nao-instalado': ['Não instalado', 'neutro'],
  erro: ['Precisa de atenção', 'aviso'],
}

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  reload: () => Promise<unknown>
  /** Muda a cada pedido de nova verificação. */
  round: number
  /** As conexões mudaram: os seletores de IA precisam saber. */
  changed: () => void
  notify: (notice: Notice | null) => void
}

/** Conecta as IDEs e diz qual delas é a IA de sempre. */
export function IdeSettings({ settings, save, reload, round, changed, notify }: Props) {
  const [clients, setClients] = useState<IdeClientStatus[] | null>(null)
  const [busy, setBusy] = useState(false)
  const { online, listening } = useIde()
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const refresh = (work: Promise<IdeClientStatus[]>) => {
    setBusy(true)
    return work
      .then(setClients)
      .catch(fail)
      .finally(() => setBusy(false))
  }
  useEffect(() => void refresh(sentinel.ideClients()), [round])
  const change = (work: Promise<IdeClientStatus[]>, done?: string) =>
    refresh(
      work.then(async (next) => {
        await reload()
        changed()
        if (done) notify({ kind: 'ok', text: done })
        return next
      }),
    )
  const choose = (client: string) => void save({ connector: 'ide', models: { ...settings.models, ide: client } })
  const manual = online.filter((client) => !IDE_CLIENTS.some((id) => id === client))
  const radio = (client: string) => (
    <label className="check">
      <input
        type="radio"
        name="connector"
        checked={(settings.connector === 'ide' || settings.ideOnly) && settings.models.ide === client}
        onChange={() => choose(client)}
      />
      <strong>{ideName(client)}, na IDE</strong>
    </label>
  )
  const usage = (client: string) =>
    listening.includes(client) ? <Badge tone="ok">À escuta</Badge> : online.includes(client) ? <Badge tone="ok">Em uso</Badge> : null

  return (
    <div className="connector-group">
      <h3>IDE</h3>
      <p className="hint">
        O agente da sua IDE responde aos pedidos do SentinelQA com o modelo que você escolheu no chat dela. Ele também pode usar o
        navegador, os testes e os bugs daqui por conta própria. Vale para ele a permissão que você deu na IDE. Depois de conectar, reinicie
        a IDE.
      </p>
      <label className="check">
        <input type="checkbox" checked={settings.ideOnly} onChange={({ target }) => void save({ ideOnly: target.checked }).then(changed)} />
        Usar só a IDE
      </label>
      <p className="hint">As outras IAs saem das listas, e nenhum programa de terminal é aberto para verificar ou responder.</p>
      <div className="cards">
        {!clients && <p className="hint">Verificando as IDEs.</p>}
        {clients?.map((item) => {
          const [label, tone] = STATE[item.state]
          // O VS Code tem dois formatos de configuração e é uma IDE só.
          const first = clients.find(({ client, state }) => client === item.client && state === 'conectado')
          return (
            <div key={item.id} className="connector" role="group" aria-label={`${item.name}, na IDE`}>
              {item === first ? radio(item.client) : <strong>{item.name}</strong>}
              {(item === first && usage(item.client)) || <Badge tone={tone}>{label}</Badge>}
              <p className="hint">{item.hint}</p>
              {item.detail && <p className="warning-text">{item.detail}</p>}
              {item.state === 'disponivel' && (
                <button
                  disabled={busy}
                  onClick={() =>
                    void change(sentinel.connectIde(item.id), `${item.name} conectado. Reinicie a IDE para ela carregar as ferramentas.`)
                  }
                >
                  <Plug size={14} aria-hidden /> Conectar
                </button>
              )}
              {item.state === 'conectado' && (
                <button disabled={busy} onClick={() => void change(sentinel.disconnectIde(item.id))}>
                  Desconectar
                </button>
              )}
            </div>
          )
        })}
        {manual.map((client) => (
          <div key={client} className="connector" role="group" aria-label={`${client}, na IDE`}>
            {radio(client)}
            {usage(client)}
            <p className="hint">Conectado pela configuração copiada.</p>
          </div>
        ))}
      </div>
      <div>
        <button
          className="link"
          onClick={() =>
            void sentinel
              .ideConfig()
              .then(sentinel.copyText)
              .then(() => notify({ kind: 'ok', text: 'Configuração copiada.' }), fail)
          }
        >
          Copiar a configuração para outro programa
        </button>
      </div>
    </div>
  )
}
