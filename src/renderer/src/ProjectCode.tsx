import { ChevronRight, Copy, Info, SquareArrowOutUpRight, TriangleAlert, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ItemKind } from '../../shared/project'
import type { ProjectItem, ProjectView } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { confirmAction } from './ui/Dialog'

type Notify = (notice: Notice | null) => void

/** Como o código de um item está em relação aos passos dele. */
export interface CodeState {
  item: ProjectItem
  /** Arquivos alterados à mão, à espera da escolha. */
  edited: string[]
  manual: boolean
}

export function codeState(project: ProjectView | null, matches: (item: ProjectItem) => boolean): CodeState | null {
  const edited = project?.edited.filter(matches) ?? []
  const manual = project?.manual.find(matches)
  const item = edited[0] ?? manual
  return item ? { item, edited: edited.map(({ file }) => file), manual: manual !== undefined } : null
}

const THIS: Record<ItemKind, string> = { teste: 'deste teste', tela: 'desta tela', fluxo: 'deste fluxo' }
const STEPS: Record<ItemKind, string> = { teste: 'os passos', tela: 'os elementos', fluxo: 'os passos' }

/** Volta a gerar o código, depois de confirmar. */
async function regenerate({ kind, id }: ProjectItem, notify: Notify): Promise<void> {
  const yes = await confirmAction({
    title: 'Gerar o código de novo?',
    text: `O código volta a seguir ${STEPS[kind]} do SentinelQA. O arquivo de agora é guardado em uma cópia neste computador.`,
    action: 'Gerar de novo',
    safe: true,
  })
  if (!yes) return
  try {
    notify({ kind: 'ok', text: `Código gerado de novo. A cópia do anterior está em ${await sentinel.regenerateProjectCode(kind, id)}` })
  } catch (error) {
    notify({ kind: 'erro', text: messageOf(error) })
  }
}

/** O código foi alterado fora do aplicativo, ou é mantido por uma pessoa. */
export function ProjectCode({ state, notify }: { state: CodeState; notify: Notify }) {
  const { item, edited, manual } = state
  if (manual) return <KeptCode item={item} notify={notify} />
  return (
    <section className="decide" aria-labelledby="codigo-alterado">
      <header>
        <TriangleAlert size={16} aria-hidden />
        <div>
          <h3 id="codigo-alterado">O código {THIS[item.kind]} foi alterado fora do SentinelQA</h3>
          {edited.map((file) => (
            <code key={file}>{file}</code>
          ))}
          <p className="hint">Escolha qual vale para voltar a editar. Até lá, nada é gravado por cima.</p>
        </div>
      </header>
      <div className="two">
        <div>
          <strong>Manter o código</strong>
          <p>O arquivo fica como está e passa a ser mudado só no editor de código. Aqui, {STEPS[item.kind]} deixam de ser editados.</p>
          <button
            onClick={() =>
              void sentinel
                .keepProjectCode(item.kind, item.id)
                .then(() => notify({ kind: 'ok', text: 'O código é seu: o SentinelQA não o altera mais.' }))
                .catch((error) => notify({ kind: 'erro', text: messageOf(error) }))
            }
          >
            Manter o código
          </button>
        </div>
        <div>
          <strong>Gerar de novo</strong>
          <p>O código volta a seguir {STEPS[item.kind]} abaixo. O arquivo de agora é guardado em uma cópia neste computador.</p>
          <button onClick={() => void regenerate(item, notify)}>Gerar de novo</button>
        </div>
      </div>
      <p className="hint">O SentinelQA executa {STEPS[item.kind]}, e não o código alterado.</p>
    </section>
  )
}

function KeptCode({ item, notify }: { item: ProjectItem; notify: Notify }) {
  const [files, setFiles] = useState<{ file: string; text: string }[]>([])
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  useEffect(() => void sentinel.projectCode(item.kind, item.id).then(setFiles, fail), [item])
  const main = files.find(({ file }) => file.endsWith('.ts')) ?? files[0]
  const command = main?.file.startsWith('tests/') ? `npx playwright test ${main.file}` : null
  return (
    <section className="kept" aria-label="Código mantido">
      <div className="note">
        <Info size={16} aria-hidden />
        <div>
          <strong>O código {THIS[item.kind]} é mantido por você</strong>
          <p>
            {command
              ? 'O SentinelQA não executa este código, e sim os passos de antes. Para executar o arquivo, use o Playwright na pasta do projeto:'
              : `Mude o arquivo no editor de código. Os testes daqui continuam usando ${STEPS[item.kind]} de antes.`}
          </p>
          {command && (
            <div className="row">
              <code>{command}</code>
              <button
                className="icon"
                aria-label="Copiar o comando"
                title="Copiar o comando"
                onClick={() => void sentinel.copyText(command).then(() => notify({ kind: 'ok', text: 'Comando copiado.' }), fail)}
              >
                <Copy size={14} />
              </button>
            </div>
          )}
          <div className="row wrap">
            {main && (
              <button onClick={() => void sentinel.revealProject(main.file).catch(fail)}>
                <SquareArrowOutUpRight size={14} aria-hidden /> Mostrar na pasta
              </button>
            )}
            <button onClick={() => void regenerate(item, notify)}>
              <Undo2 size={14} aria-hidden /> Voltar aos passos
            </button>
          </div>
        </div>
      </div>
      {main && (
        <details open>
          <summary>
            <ChevronRight size={14} aria-hidden /> <code>{main.file}</code> <small>Só leitura</small>
          </summary>
          <pre className="code">{main.text}</pre>
        </details>
      )}
    </section>
  )
}

/** Arquivos do projeto que não puderam ser lidos. Os outros itens continuam na lista. */
export function DamagedFiles({ project, notify }: { project: ProjectView | null; notify: Notify }) {
  if (!project?.damaged.length) return null
  const { damaged } = project
  return (
    <details className="damaged" open>
      <summary>
        <ChevronRight size={14} aria-hidden /> <TriangleAlert size={16} className="warning-text" aria-hidden />
        <strong>{damaged.length === 1 ? '1 arquivo não pôde ser lido' : `${damaged.length} arquivos não puderam ser lidos`}</strong>
      </summary>
      <ul>
        {damaged.map((item) => (
          <li key={item.file}>
            <div>
              <code>{item.file}</code>
              <span>{item.message}</span>
            </div>
            <button
              aria-label={`Mostrar na pasta: ${item.file}`}
              onClick={() => void sentinel.revealProject(item.file).catch((error) => notify({ kind: 'erro', text: messageOf(error) }))}
            >
              <SquareArrowOutUpRight size={14} aria-hidden /> Mostrar na pasta
            </button>
          </li>
        ))}
      </ul>
      <p className="hint">Nada foi apagado. Corrija o arquivo, e o item volta sozinho para a lista.</p>
    </details>
  )
}
