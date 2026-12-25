import { Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { failed } from '../../shared/network'
import { formatBody } from '../../shared/response'
import { emptied, SIMULATED, type Simulation } from '../../shared/simulate'
import type { NetworkDetail, NetworkEntry } from '../../shared/types'
import { sentinel } from './bridge'

/** Chamada escolhida na lista. A regra vale para o mesmo endereço, sem os parâmetros. */
export const pathOf = (url: string): string => {
  const { origin, pathname } = new URL(url)
  return origin + pathname
}

interface Props {
  entry: NetworkEntry
  /** De onde vêm os dados e o cURL: o navegador, se nada for dito. */
  source?: { detail: (id: number) => Promise<NetworkDetail | null>; curl: (id: number) => Promise<void> }
  /** Última resposta do sistema para o mesmo endereço, de onde sai a versão vazia. */
  real?: number
  canReport: boolean
  /** Um teste, um agente ou uma gravação está com o navegador. */
  locked?: boolean
  onReport: (id: number) => void
  onTest?: (id: number) => void
  onCopied: (what: string) => void
  simulate?: (rule: Simulation) => void
  act: (work: Promise<unknown>) => void
}

const BROWSER: NonNullable<Props['source']> = { detail: (id) => sentinel.requestDetail(id), curl: (id) => sentinel.copyCurl(id) }

export function RequestDetail({ entry, source = BROWSER, real = entry.id, canReport, locked, onReport, onTest, onCopied, simulate, act }: Props) {
  const [detail, setDetail] = useState<NetworkDetail | null>(null)
  const [simulating, setSimulating] = useState(false)
  useEffect(() => {
    let stale = false
    void source.detail(entry.id).then((value) => !stale && setDetail(value))
    return () => {
      stale = true
    }
  }, [entry.id, entry.status, entry.durationMs])
  if (!detail) return null

  const copy = (what: string, text: string) => act(sentinel.copyText(text).then(() => onCopied(what)))
  const target = { method: detail.method, url: pathOf(detail.url) }
  const presets: { label: string; rule: Simulation | (() => Promise<Simulation>) }[] = [
    { label: 'Erro 500', rule: { ...target, effect: 'resposta', status: 500, body: '{"erro":"Falha simulada"}' } },
    {
      label: 'Vazia',
      rule: async () => ({
        ...target,
        effect: 'resposta',
        status: 200,
        body: emptied((await sentinel.requestDetail(real))?.responseBody ?? null),
      }),
    },
    { label: 'Demora de 5 s', rule: { ...target, effect: 'lenta', seconds: 5 } },
    { label: 'Sem conexão', rule: { ...target, effect: 'sem-conexao' } },
  ]
  const lines = (map: Record<string, string>) =>
    Object.entries(map)
      .map(([name, value]) => `${name}: ${value}`)
      .join('\n')

  return (
    <div className="detail scroll">
      <strong className={failed(detail) ? 'error-text' : undefined}>
        {detail.method} {detail.status ?? detail.error ?? 'em andamento'}
      </strong>
      {detail.status !== null && detail.error && <p className="error-text">A resposta chegou, mas o navegador não a entregou à página: {detail.error}</p>}
      {detail.interrupted && (
        <p className="hint">O sistema respondeu com sucesso e a página não leu o resto, em geral porque mudou de tela. Não é uma falha.</p>
      )}
      {detail.simulated && <p className="warning-text">{SIMULATED}</p>}
      <p className="hint wide">{detail.url}</p>
      <div className="row wrap">
        <button
          className="primary"
          disabled={!canReport}
          title={canReport ? undefined : 'Salve ou descarte o relato aberto antes de começar outro'}
          onClick={() => onReport(detail.id)}
        >
          Relatar requisição
        </button>
        {onTest && (
          // O segundo clique de um clique duplo chega depois de o primeiro teste já estar salvo.
          <button title="Salva um teste que repete esta chamada e confere o status, sem usar IA" onClick={(event) => event.detail < 2 && onTest(detail.id)}>
            Criar teste
          </button>
        )}
        <button onClick={() => act(source.curl(detail.id).then(() => onCopied('cURL')))}>Copiar cURL</button>
        {simulate && (
          <button aria-expanded={simulating} disabled={locked} onClick={() => setSimulating(!simulating)}>
            Simular
          </button>
        )}
      </div>
      {simulating && simulate && (
        <div className="simulate" role="group" aria-label="Simular resposta">
          <p className="hint">Da próxima vez que a página chamar este endereço, ela recebe:</p>
          <div className="row wrap">
            {presets.map(({ label, rule }) => (
              <button
                key={label}
                onClick={() => {
                  setSimulating(false)
                  if (typeof rule === 'function') act(rule().then(simulate))
                  else simulate(rule)
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      <Block title="Enviado" cut={detail.requestCut} text={formatBody(detail.requestBody ?? '')} copy={copy} />
      <Block title="Resposta" cut={detail.responseCut} text={formatBody(detail.responseBody ?? '')} copy={copy} />
      <Block title="Cabeçalhos do pedido" text={lines(detail.requestHeaders)} copy={copy} />
      <Block title="Cabeçalhos da resposta" text={lines(detail.responseHeaders)} copy={copy} />
    </div>
  )
}

function Block({ title, text, cut, copy }: { title: string; text: string; cut?: boolean; copy: (what: string, text: string) => void }) {
  if (!text) return null
  return (
    <>
      <div className="row">
        <h4>{title}</h4>
        <button className="icon" aria-label={`Copiar: ${title}`} title="Copiar" onClick={() => copy(title, text)}>
          <Copy size={13} />
        </button>
      </div>
      <pre>{text}</pre>
      {cut && <p className="hint">O corpo é grande, e só o começo foi guardado. O aplicativo recebeu tudo.</p>}
    </>
  )
}
