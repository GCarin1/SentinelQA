import { Copy, Plug, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { IDE_PROMPT, type IdeClientStatus, type IdeTask } from '../../shared/ide'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { Badge, type Tone } from './ui/Badge'

const CLIENT_STATE: Record<IdeClientStatus['state'], string> = {
  conectado: 'Conectado',
  disponivel: 'Não conectado',
  'nao-instalado': 'Não instalado',
  erro: 'Precisa de atenção',
}
const TASK_STATE: Record<IdeTask['state'], string> = {
  fila: 'Na fila',
  andamento: 'Com a IDE',
  concluida: 'Concluída',
  falhou: 'Não concluída',
}

const CLIENT_TONE: Record<IdeClientStatus['state'], Tone> = { conectado: 'ok', disponivel: 'destaque', 'nao-instalado': 'neutro', erro: 'aviso' }
const TASK_TONE: Record<IdeTask['state'], Tone> = { fila: 'neutro', andamento: 'andamento', concluida: 'ok', falhou: 'erro' }

interface Props {
  tasks: IdeTask[]
  online: string[]
  notify: (notice: Notice | null) => void
}

export function IdePage({ tasks, online, notify }: Props) {
  const [clients, setClients] = useState<IdeClientStatus[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [request, setRequest] = useState('')
  const [target, setTarget] = useState('')
  const ides = [...new Set(online)]
  // A IDE escolhida pode ter saído.
  const chosen = ides.includes(target) ? target : ''
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const refresh = (work: Promise<IdeClientStatus[]>) => {
    setBusy(true)
    return work.then(setClients).catch(fail).finally(() => setBusy(false))
  }
  const copy = (text: string, done: string) =>
    sentinel.copyText(text).then(() => notify({ kind: 'ok', text: done })).catch(fail)

  useEffect(() => void refresh(sentinel.ideClients()), [])

  return (
    <div className="settings ide scroll">
      <section>
        <div className="row">
          <h2>Conexão com a IDE</h2>
          <button disabled={busy} onClick={() => refresh(sentinel.ideClients())}>
            <RefreshCw size={14} className={busy ? 'spin' : undefined} aria-hidden /> Verificar de novo
          </button>
        </div>
        <p className="hint">
          O agente da sua IDE passa a usar o navegador, os testes e os bugs do SentinelQA, com a IA que você já tem nela. Depois
          de conectar, reinicie a IDE e mantenha o SentinelQA aberto.
        </p>
        <p role="status" className={online.length ? 'live on' : 'live'}>{online.length ? `Em uso agora por: ${online.join(', ')}` : 'Nenhuma IDE em uso agora.'}</p>
        {!clients && <p className="hint">Verificando as IDEs.</p>}
        {clients?.map((client) => (
          <div key={client.id} className="connector" role="group" aria-label={client.name}>
            <strong>{client.name}</strong>
            <Badge tone={CLIENT_TONE[client.state]}>{CLIENT_STATE[client.state]}</Badge>
            <p className="hint">{client.hint}</p>
            {client.detail && <p className="warning-text">{client.detail}</p>}
            {client.state === 'disponivel' && (
              <button disabled={busy} onClick={() => refresh(sentinel.connectIde(client.id))}>
                <Plug size={14} aria-hidden /> Conectar
              </button>
            )}
            {client.state === 'conectado' && (
              <button disabled={busy} onClick={() => refresh(sentinel.disconnectIde(client.id))}>
                Desconectar
              </button>
            )}
          </div>
        ))}
        <button
          className="link"
          onClick={() => sentinel.ideConfig().then((text) => copy(text, 'Configuração copiada.')).catch(fail)}
        >
          Copiar a configuração para colar em outro programa
        </button>
      </section>
      <section>
        <h2>Tarefas para a IDE</h2>
        <form
          className="bug-form"
          onSubmit={(event) => {
            event.preventDefault()
            sentinel.addIdeTask(request, null, chosen || null).then(() => setRequest('')).catch(fail)
          }}
        >
          <label>
            Pedido
            <textarea
              rows={3}
              required
              placeholder="Exemplo: crie um teste do cadastro de cliente em https://loja.exemplo.com."
              value={request}
              onChange={({ target }) => setRequest(target.value)}
            />
          </label>
          {ides.length > 1 && (
            <label>
              Quem faz
              <select value={chosen} onChange={({ target: { value } }) => setTarget(value)}>
                <option value="">A primeira IDE que pedir</option>
                {ides.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
          )}
          <div className="row wrap">
            <button className="primary">Pôr na fila</button>
            <button type="button" onClick={() => copy(IDE_PROMPT, 'Pedido copiado. Cole no chat do agente da IDE.')}>
              <Copy size={14} aria-hidden /> Copiar pedido para o agente
            </button>
          </div>
        </form>
        <p className="hint">A IDE só começa quando você fala com o agente dela. Cole o pedido copiado no chat para ele esvaziar a fila.</p>
        <ul className="tasks">
          {tasks.map((task) => (
            <li key={task.id} className="connector">
              <strong>
                {task.id}. {task.request}
              </strong>
              <Badge tone={TASK_TONE[task.state]}>{TASK_STATE[task.state]}</Badge>
              {task.state === 'fila' && task.target && (
                <p className="hint">
                  Para: {task.target}.{!ides.includes(task.target) && ' Ela não está em uso agora: a tarefa espera ela voltar.'}
                </p>
              )}
              {task.state !== 'fila' && task.takenBy && <p className="hint">Com: {task.takenBy}.</p>}
              {task.result && <p className="hint">{task.result}</p>}
              {task.state !== 'andamento' && (
                <button className="link" onClick={() => sentinel.removeIdeTask(task.id).catch(fail)}>
                  Remover
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
