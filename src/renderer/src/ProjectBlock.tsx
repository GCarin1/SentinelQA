import { Check, ChevronDown, Folder, FolderOpen, FolderPlus, FolderX, GitBranch, SquareArrowOutUpRight, TriangleAlert } from 'lucide-react'
import type { ProjectView, Settings } from '../../shared/types'
import { versionsSummary, type VersionsView } from '../../shared/versions'

interface Props {
  project: ProjectView | null
  recent: Settings['projects']
  compact: boolean
  /** A página Criar projeto está aberta. */
  current: boolean
  versions: VersionsView | null
  atVersions: boolean
  openVersions: () => void
  open: boolean
  setOpen: (open: boolean) => void
  create: () => void
  /** Null pergunta qual pasta abrir. */
  change: (dir: string | null) => void
  reveal: () => void
  close: () => void
}

/** De onde vêm os testes: deste computador ou de um projeto em uma pasta. */
export function ProjectBlock({
  project,
  recent,
  compact,
  current,
  versions,
  atVersions,
  openVersions,
  open,
  setOpen,
  create,
  change,
  reveal,
  close,
}: Props) {
  const problems = project?.damaged.length ?? 0
  const note = problems === 1 ? '1 arquivo com problema' : `${problems} arquivos com problema`
  // Sem projeto e sem nenhum recente, não há o que escolher: o clique cria.
  const menu = project !== null || recent.length > 0
  const title = project?.name ?? 'Sem projeto'
  const text = project ? (problems ? note : 'Projeto aberto') : 'Testes deste computador'
  const others = recent.filter(({ dir }) => dir !== project?.dir)
  const choose = (action: () => void) => () => {
    setOpen(false)
    action()
  }
  return (
    <div className="project" role="group" aria-label="Projeto">
      <button
        className="where"
        aria-label={compact ? `${menu ? `${title}. ` : 'Criar projeto. '}${text}` : undefined}
        title={project?.dir ?? (compact ? 'Criar projeto' : undefined)}
        aria-current={current ? 'page' : undefined}
        aria-expanded={menu ? open : undefined}
        onClick={menu ? () => setOpen(!open) : create}
      >
        {project ? <Folder size={17} strokeWidth={1.75} aria-hidden /> : <FolderPlus size={17} strokeWidth={1.75} aria-hidden />}
        <span>
          <strong>{menu ? title : 'Criar projeto'}</strong>
          <small className={problems ? 'warning-text' : undefined}>{text}</small>
        </span>
        {menu && <ChevronDown size={14} aria-hidden />}
        {problems > 0 && <TriangleAlert className="pip" size={12} aria-hidden />}
      </button>
      {menu && open && !compact && (
        <ul>
          {project && (
            <li>
              <button aria-current="true" title={project.dir} onClick={() => setOpen(false)}>
                <Check size={17} aria-hidden /> <span>{project.name}</span>
              </button>
            </li>
          )}
          {others.map(({ name, dir }) => (
            <li key={dir}>
              <button title={dir} onClick={choose(() => change(dir))}>
                <Folder size={17} strokeWidth={1.75} aria-hidden /> <span>{name}</span>
              </button>
            </li>
          ))}
          <li>
            <button onClick={choose(() => change(null))}>
              <FolderOpen size={17} strokeWidth={1.75} aria-hidden /> <span>Abrir uma pasta</span>
            </button>
          </li>
          <li>
            <button onClick={choose(create)}>
              <FolderPlus size={17} strokeWidth={1.75} aria-hidden /> <span>Criar projeto</span>
            </button>
          </li>
          {project && (
            <li className="apart">
              <button onClick={choose(reveal)}>
                <SquareArrowOutUpRight size={17} strokeWidth={1.75} aria-hidden /> <span>Mostrar a pasta</span>
              </button>
            </li>
          )}
          {project && (
            <li>
              <button title="Volta aos testes deste computador. A pasta continua onde está." onClick={choose(close)}>
                <FolderX size={17} strokeWidth={1.75} aria-hidden /> <span>Fechar projeto</span>
              </button>
            </li>
          )}
        </ul>
      )}
      {project && versions && (
        <button
          className="where lane-link"
          aria-label={compact ? `Versões, ${versions.branch ? `branch ${versions.branch}, ` : ''}${versionsSummary(versions)}` : undefined}
          title={compact ? `Versões: ${versionsSummary(versions)}` : undefined}
          aria-current={atVersions ? 'page' : undefined}
          onClick={openVersions}
        >
          <GitBranch size={17} strokeWidth={1.75} aria-hidden />
          <span>
            <strong>Versões</strong>
            {versions.branch && <span title={versions.branch}>{versions.branch}</span>}
            <small>{versionsSummary(versions)}</small>
          </span>
          {compact && (versions.changes > 0 || versions.ahead > 0 || versions.behind > 0) && <i className="dot" aria-hidden />}
        </button>
      )}
    </div>
  )
}
