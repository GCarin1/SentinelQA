import { AppWindow, Blocks, ChevronRight, FileText, FolderOpen, FolderPlus, ListChecks, Shapes, Table2, Wrench, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { missingSecrets } from '../../shared/data'
import type { ProjectDefaults } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'

interface Props {
  notify: (notice: Notice | null) => void
  /** O projeto foi criado ou aberto. */
  opened: () => void
  close: () => void
}

const PARTS = [
  { Icon: ListChecks, dir: 'tests', name: 'Testes', text: 'Um arquivo por teste' },
  { Icon: Blocks, dir: 'flows', name: 'Fluxos', text: 'Passos que vários testes repetem' },
  { Icon: AppWindow, dir: 'pages', name: 'Telas', text: 'Os elementos de cada tela, com nome' },
  { Icon: Table2, dir: 'data', name: 'Dados', text: 'Tabelas e ambientes, sem senhas' },
  { Icon: FileText, dir: 'features', name: 'Gherkin', text: 'A versão em texto de cada teste' },
  { Icon: Wrench, dir: 'core', name: 'Base', text: 'O que o Playwright usa para executar' },
  { Icon: Shapes, dir: '.sentinelqa', name: 'Passos', text: 'O que você monta aqui. O código é gerado a partir disto' },
]

const plural = (count: number) => (count === 1 ? '1 teste' : `${count} testes`)

const folderName = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'projeto'

/** Diz que o projeto abriu e, quando faltam senhas, onde preenchê-las. */
export async function announceOpen(notify: Props['notify'], text: string): Promise<void> {
  const { data, environments } = await sentinel.getSettings()
  const missing = missingSecrets([...data, ...environments.flatMap((item) => item.data ?? [])])
  notify({
    kind: 'ok',
    text: missing
      ? `${text} ${missing === 1 ? 'Falta 1 senha' : `Faltam ${missing} senhas`} neste computador: preencha em Testes, Dados.`
      : text,
  })
}

/** Cria a pasta de um projeto ou abre uma que já existe. */
export function ProjectPage({ notify, opened, close }: Props) {
  const [defaults, setDefaults] = useState<ProjectDefaults | null>(null)
  const [name, setName] = useState('')
  /** Null acompanha o nome do projeto. */
  const [place, setPlace] = useState<string | null>(null)
  const [site, setSite] = useState('')
  const [copy, setCopy] = useState(true)
  const [login, setLogin] = useState('')
  const [workflow, setWorkflow] = useState(false)
  const [working, setWorking] = useState(false)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  useEffect(() => {
    sentinel.projectDefaults().then((next) => {
      setDefaults(next)
      setSite(next.site)
      setLogin(next.login ?? '')
    }, fail)
  }, [])
  if (!defaults) return null
  const separator = defaults.parent.includes('\\') ? '\\' : '/'
  const dir = place ?? `${defaults.parent}${separator}${folderName(name)}`
  const act = async (action: () => Promise<void>) => {
    setWorking(true)
    try {
      await action()
    } catch (error) {
      fail(error)
    } finally {
      setWorking(false)
    }
  }
  const create = () =>
    act(async () => {
      const copying = copy && defaults.tests > 0
      await sentinel.createProject({ name, dir, site, copy: copying, login: copying && login ? login : null, workflow })
      opened()
      await announceOpen(notify, copying ? `Projeto criado com ${plural(defaults.tests)}.` : 'Projeto criado.')
    })
  const openFolder = () =>
    act(async () => {
      if (!(await sentinel.openProject(null))) return
      opened()
      await announceOpen(notify, 'Projeto aberto.')
    })
  return (
    <form
      className="register project-page"
      aria-label="Criar projeto"
      onSubmit={(event) => {
        event.preventDefault()
        void create()
      }}
    >
      <header className="register-head">
        <div className="row">
          <h2>Criar projeto</h2>
          <div className="spacer" />
          <button type="button" className="icon" aria-label="Fechar sem criar" title="Fechar sem criar" onClick={close}>
            <X size={16} />
          </button>
        </div>
      </header>
      <div className="project-body">
        <div className="scroll project-form">
          <div className="opened-from">
            <p>Um projeto é uma pasta neste computador com os testes de um sistema. Já tem uma?</p>
            <button type="button" disabled={working} onClick={() => void openFolder()}>
              <FolderOpen size={14} aria-hidden /> Abrir uma pasta
            </button>
          </div>
          <label>
            Nome do projeto
            <input autoFocus required maxLength={80} value={name} onChange={({ target }) => setName(target.value)} />
          </label>
          <div className="field">
            <label htmlFor="onde-guardar">Onde guardar</label>
            <div className="row">
              <input id="onde-guardar" required spellCheck={false} value={dir} onChange={({ target }) => setPlace(target.value)} />
              <button
                type="button"
                onClick={() =>
                  void sentinel
                    .chooseProjectPlace()
                    .then((parent) => parent && setPlace(`${parent.replace(/[\\/]$/, '')}${separator}${folderName(name)}`))
                    .catch(fail)
                }
              >
                <FolderOpen size={14} aria-hidden /> Escolher
              </button>
            </div>
          </div>
          <label>
            Endereço do sistema em teste
            <input
              spellCheck={false}
              placeholder="https://homologacao.exemplo.com"
              value={site}
              onChange={({ target }) => setSite(target.value)}
            />
          </label>
          {defaults.tests > 0 && (
            <div className="field">
              <label className="check">
                <input type="checkbox" checked={copy} onChange={({ target }) => setCopy(target.checked)} />
                Levar {defaults.tests === 1 ? 'o teste que já está' : `os ${defaults.tests} testes que já estão`} neste computador
              </label>
              <small className="under-check">
                Vão também as telas, os fluxos, as suítes e os dados. É uma cópia: os originais continuam aqui.
              </small>
            </div>
          )}
          {defaults.tests > 0 && copy && defaults.logins.length > 0 && (
            <label>
              Fluxo que entra no sistema
              <select value={login} onChange={({ target }) => setLogin(target.value)}>
                <option value="">Nenhum</option>
                {defaults.logins.map((flow) => (
                  <option key={flow}>{flow}</option>
                ))}
              </select>
              <small>Roda uma vez, e os testes no Playwright já começam com a sessão aberta.</small>
            </label>
          )}
          <details>
            <summary>
              <ChevronRight size={14} aria-hidden /> <span>Mais opções</span>
            </summary>
            <div className="field">
              <label className="check">
                <input type="checkbox" checked={workflow} onChange={({ target }) => setWorkflow(target.checked)} />
                Incluir o arquivo de execução do GitHub Actions
              </label>
              <small className="under-check">Só serve se a pasta for para o GitHub. Se não souber, deixe desligado.</small>
            </div>
          </details>
        </div>
        <aside className="scroll" aria-label="O que será criado">
          <h3>O que será criado</h3>
          <ul>
            {PARTS.map(({ Icon, dir: folder, name: title, text }) => (
              <li key={folder}>
                <Icon size={16} aria-hidden />
                <code>{folder}/</code>
                <div>
                  <strong>{title}</strong>
                  <small>{text}</small>
                </div>
              </li>
            ))}
          </ul>
          <p className="hint">É um projeto Playwright comum: quem programa pode abrir e executar sem o SentinelQA.</p>
        </aside>
      </div>
      <footer className="foot">
        <button className="primary" disabled={working}>
          <FolderPlus size={14} aria-hidden /> {working ? 'Criando' : 'Criar projeto'}
        </button>
        <button type="button" disabled={working} onClick={close}>
          Cancelar
        </button>
        <span className="hint">Senhas, falhas e vídeos não vão para a pasta.</span>
      </footer>
    </form>
  )
}
