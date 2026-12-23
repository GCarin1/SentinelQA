import { ChevronRight, Check, ExternalLink } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { PublishPreview } from '../../shared/versions'
import { messageOf, sentinel } from './bridge'
import { Modal } from './ui/Dialog'

const count = (total: number, one: string, many: string) => (total === 1 ? `1 ${one}` : `${total} ${many}`)

/** Liga o projeto a um repositório vazio. Nada é enviado antes de a pessoa ver o que vai. */
export function PublishDialog({ close, done }: { close: () => void; done: () => void }) {
  const [url, setUrl] = useState('')
  const [preview, setPreview] = useState<PublishPreview | null>(null)
  const [working, setWorking] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const run = async (label: string, work: () => Promise<void>) => {
    setWorking(label)
    setProblem(null)
    try {
      await work()
    } catch (error) {
      setProblem(messageOf(error))
    } finally {
      setWorking(null)
    }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (preview)
      void run('Enviando', async () => {
        await sentinel.publishProject(preview.url)
        done()
      })
    else void run('Conferindo o repositório', async () => setPreview(await sentinel.previewPublish(url)))
  }
  return (
    <Modal title="Ligar a um repositório" close={close}>
      <form onSubmit={submit}>
        <p className="hint">O repositório guarda uma cópia das versões fora deste computador e permite trabalhar em equipe.</p>
        <ol className="publish-steps">
          <li>
            <strong>Crie um repositório vazio</strong>
            <span>No GitHub, o nome já vem preenchido e ele nasce privado. Não marque a opção de criar um README.</span>
            <button type="button" onClick={() => void sentinel.openNewRepository().catch((error) => setProblem(messageOf(error)))}>
              <ExternalLink size={14} aria-hidden /> Abrir o GitHub
            </button>
          </li>
          <li>
            <label>
              <strong>Cole o endereço dele</strong>
              <input
                value={url}
                placeholder="https://github.com/time/loja-testes"
                disabled={working !== null}
                onChange={({ target }) => {
                  setUrl(target.value)
                  setPreview(null)
                }}
              />
            </label>
            <span>O login acontece no navegador, pelo Git. O SentinelQA não vê a sua senha.</span>
          </li>
          {preview && (
            <li>
              <strong>Confira o que vai</strong>
              <span>
                A branch {preview.branch}, com {count(preview.versions, 'versão', 'versões')}: {count(preview.tests.length, 'teste', 'testes')},{' '}
                {count(preview.flows.length, 'fluxo', 'fluxos')} e {count(preview.screens.length, 'tela', 'telas')}. Senhas, execuções, capturas e bugs
                não vão.
              </span>
              <details>
                <summary>
                  <ChevronRight size={14} aria-hidden /> Ver a lista
                </summary>
                <dl className="scroll">
                  {(
                    [
                      ['Testes', preview.tests],
                      ['Fluxos', preview.flows],
                      ['Telas', preview.screens],
                      ['Arquivos que não são do SentinelQA', preview.others],
                    ] as const
                  ).map(
                    ([title, names]) =>
                      names.length > 0 && (
                        <div key={title}>
                          <dt>{title}</dt>
                          <dd>{names.join(', ')}</dd>
                        </div>
                      ),
                  )}
                </dl>
                <p className="hint">Vão também o código gerado e a base do projeto.</p>
              </details>
              {preview.others.length > 0 && (
                <span className="warning-text">
                  {count(preview.others.length, 'arquivo que não é', 'arquivos que não são')} do SentinelQA também vão. Confira a lista.
                </span>
              )}
              {preview.unsaved > 0 && (
                <span className="warning-text">
                  {preview.unsaved === 1 ? '1 mudança ainda não salva fica' : `${preview.unsaved} mudanças ainda não salvas ficam`} de fora.
                </span>
              )}
            </li>
          )}
        </ol>
        {problem && (
          <p className="error-text" role="alert">
            {problem}
          </p>
        )}
        <div className="row end">
          {working && (
            <button type="button" className="link" onClick={() => void sentinel.cancelVersions()}>
              Interromper
            </button>
          )}
          <button type="button" onClick={close}>
            Deixar para depois
          </button>
          <button className="primary" disabled={working !== null || !url.trim()}>
            {preview && <Check size={14} aria-hidden />} {working ?? (preview ? 'Ligar e enviar' : 'Conferir')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
