import { ArrowDown, ArrowUp, ClipboardPen, Compass, Copy, CopyPlus, Download, Pencil, Play, Plus, Search, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { bugsOf, minutesBetween, RESULT_LABEL, SESSION_MINUTES, STATE_LABEL, stateOf, type ManualWork, type RunState, type Script, type ScriptRun, type ScriptText } from '../../shared/manual'
import type { Bug } from '../../shared/types'
import type { Notice } from './App'
import { messageOf, sentinel, useOnce } from './bridge'
import { Notes, ResultMark } from './WorkPanel'
import { Badge, type Tone } from './ui/Badge'
import { confirmAction } from './ui/Dialog'
import { EmptyState, Skeleton } from './ui/EmptyState'
import { canLeave, useUnsaved } from './unsaved'

interface Props {
  active: ManualWork | null
  /** Roteiro ou trabalho concluído que a página abre. */
  opened: { kind: 'roteiro' | 'feito'; id: number } | null
  goToBrowser: () => void
  openBug: (id: number) => void
  notify: (notice: Notice | null) => void
}

type Open = { kind: 'roteiro' | 'feito'; id: number } | { kind: 'editar'; script: Script | null; copy?: ScriptText } | { kind: 'sessao' } | null

const TONE: Record<RunState, Tone> = { passou: 'ok', falhou: 'erro', bloqueado: 'aviso', incompleto: 'neutro' }
const EMPTY: ScriptText = { feature: '', title: '', before: '', steps: [{ action: '', expected: '' }] }
const when = (date: string) => new Date(date).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const stateBadge = (run: ScriptRun) => <Badge tone={TONE[stateOf(run)]}>{STATE_LABEL[stateOf(run)]}</Badge>

export function ManualPage({ active, opened, goToBrowser, openBug, notify }: Props) {
  const [data, setData] = useState<{ scripts: Script[]; works: ManualWork[] } | null>(null)
  const [bugs, setBugs] = useState<Bug[]>([])
  const [tab, setTab] = useState<'roteiros' | 'feitos'>(opened?.kind === 'feito' ? 'feitos' : 'roteiros')
  const [open, setOpen] = useState<Open>(opened)
  const [search, setSearch] = useState('')
  const once = useOnce()
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const load = () => sentinel.listManual().then(setData, fail)
  useEffect(() => void load(), [active])
  useEffect(() => void sentinel.listBugs().then(setBugs, fail), [])
  const go = (next: Open) => void canLeave().then((yes) => yes && setOpen(next))
  if (!data) return <Skeleton />

  const { scripts } = data
  const works = data.works.filter(({ finishedAt }) => finishedAt !== null)
  const lastOf = (id: number) => works.find((work): work is ScriptRun => work.kind === 'roteiro' && work.script === id)
  const start = (work: () => Promise<unknown>) => once(() => work().then(goToBrowser, fail))
  const wanted = search.trim().toLowerCase()
  const matches = (...texts: string[]) => !wanted || texts.some((text) => text.toLowerCase().includes(wanted))
  const script = open?.kind === 'roteiro' ? scripts.find(({ id }) => id === open.id) : undefined
  const work = open?.kind === 'feito' ? works.find(({ id }) => id === open.id) : undefined
  const shownScripts = scripts.filter(({ title, feature }) => matches(title, feature))
  const shownWorks = works.filter(({ title }) => matches(title))
  const features = [...new Set(shownScripts.map(({ feature }) => feature))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const empty = scripts.length === 0 && works.length === 0
  const buttons = (
    <>
      <button onClick={() => go({ kind: 'sessao' })} disabled={active !== null} title={active ? 'Conclua o que está em andamento antes' : undefined}>
        <Compass size={15} aria-hidden /> Nova sessão exploratória
      </button>
      <button className="primary" onClick={() => go({ kind: 'editar', script: null })}>
        <Plus size={15} aria-hidden /> Novo roteiro
      </button>
    </>
  )

  return (
    <div className="register manual">
      <header className="register-head">
        <div className="row">
          <h2>Testes manuais</h2>
          <div className="segmented" role="group" aria-label="Mostrar">
            <button aria-pressed={tab === 'roteiros'} onClick={() => setTab('roteiros')}>
              Roteiros <small>{scripts.length}</small>
            </button>
            <button aria-pressed={tab === 'feitos'} onClick={() => setTab('feitos')}>
              Feitos <small>{works.length}</small>
            </button>
          </div>
          <label className="search">
            <Search size={14} aria-hidden />
            <input type="search" aria-label="Buscar testes manuais" placeholder="Buscar pelo nome" value={search} onChange={({ target }) => setSearch(target.value)} />
          </label>
          <div className="spacer" />
          {!empty && buttons}
        </div>
        {active && (
          <div className="row manual-active" role="status">
            <span>
              Em andamento: <strong>{active.title}</strong>
            </span>
            <button onClick={goToBrowser}>
              <Play size={14} aria-hidden /> Continuar no navegador
            </button>
          </div>
        )}
      </header>
      <div className={open ? 'register-body open' : 'register-body'}>
        <div className="register-list scroll">
          {empty && !open ? (
            <EmptyState Icon={ClipboardPen} title="Teste você mesmo, com registro" text="Escreva um roteiro e marque o resultado de cada passo ao lado do site. Ou abra uma sessão exploratória, com objetivo e tempo, e anote o que encontrar.">
              {buttons}
            </EmptyState>
          ) : tab === 'roteiros' ? (
            <ul className="bug-list">
              {features.flatMap((feature) => [
                <li key={`g ${feature}`} className="group">
                  {feature || 'Sem funcionalidade'}
                </li>,
                ...shownScripts.filter((item) => item.feature === feature).map((item) => {
                  const last = lastOf(item.id)
                  return (
                    <li key={item.id}>
                      <button aria-current={script?.id === item.id ? 'true' : undefined} onClick={() => go({ kind: 'roteiro', id: item.id })}>
                        <div>
                          <span>{item.title}</span>
                          <small>
                            {item.steps.length === 1 ? '1 passo' : `${item.steps.length} passos`}, {last ? `${STATE_LABEL[stateOf(last)].toLowerCase()} em ${when(last.startedAt)}` : 'nunca executado'}
                          </small>
                        </div>
                      </button>
                    </li>
                  )
                }),
              ])}
              {!shownScripts.length && <li className="group">{scripts.length ? 'Nenhum roteiro com esse nome.' : 'Nenhum roteiro ainda.'}</li>}
            </ul>
          ) : (
            <ul className="bug-list">
              {shownWorks.map((item) => (
                <li key={item.id}>
                  <button aria-current={work?.id === item.id ? 'true' : undefined} onClick={() => go({ kind: 'feito', id: item.id })}>
                    <div>
                      <span>{item.title}</span>
                      <small>
                        {item.kind === 'roteiro' ? `Roteiro, ${STATE_LABEL[stateOf(item)].toLowerCase()}` : `Sessão, ${item.notes.length === 1 ? '1 nota' : `${item.notes.length} notas`}`}
                        {item.bugs.length > 0 && `, ${counted(new Set(item.bugs.map(({ id }) => id)).size)}`}, {when(item.startedAt)}
                      </small>
                    </div>
                  </button>
                </li>
              ))}
              {!shownWorks.length && <li className="group">{works.length ? 'Nada com esse nome.' : 'O que você concluir aparece aqui.'}</li>}
            </ul>
          )}
        </div>
        {open?.kind === 'sessao' && <SessionForm close={() => setOpen(null)} start={(goal, minutes) => start(() => sentinel.startSession(goal, minutes))} />}
        {open?.kind === 'editar' && (
          <ScriptEditor
            key={open.script?.id ?? 'novo'}
            initial={open.script ?? open.copy ?? EMPTY}
            features={[...new Set(scripts.map(({ feature }) => feature).filter(Boolean))]}
            title={open.script ? 'Editar roteiro' : 'Novo roteiro'}
            cancel={() => go(open.script ? { kind: 'roteiro', id: open.script.id } : null)}
            save={(text) =>
              once(() =>
                sentinel.saveScript(open.script?.id ?? null, text).then(async (saved) => {
                  await load()
                  setTab('roteiros')
                  setOpen({ kind: 'roteiro', id: saved.id })
                  notify({ kind: 'ok', text: 'Roteiro salvo.' })
                }, fail),
              )
            }
          />
        )}
        {script && (
          <section className="bug-detail scroll manual-detail" aria-label="Roteiro">
            <header className="row">
              <div>
                <h2>{script.title}</h2>
                <p className="hint">
                  {script.feature || 'Sem funcionalidade'}, criado em {when(script.createdAt)}
                </p>
              </div>
              <button className="icon" aria-label="Fechar" onClick={() => setOpen(null)}>
                <X size={16} />
              </button>
            </header>
            <div className="row wrap">
              <button className="primary" disabled={active !== null} title={active ? 'Conclua o que está em andamento antes' : undefined} onClick={() => start(() => sentinel.startScript(script.id))}>
                <Play size={14} aria-hidden /> Executar
              </button>
              <button onClick={() => setOpen({ kind: 'editar', script })}>
                <Pencil size={14} aria-hidden /> Editar
              </button>
              <button onClick={() => setOpen({ kind: 'editar', script: null, copy: { ...script, title: `${script.title} (cópia)` } })}>
                <CopyPlus size={14} aria-hidden /> Duplicar
              </button>
              <button
                className="danger"
                onClick={() =>
                  void confirmAction({ title: 'Excluir este roteiro?', text: `"${script.title}" será apagado deste computador. As execuções já feitas continuam em Feitos.`, action: 'Excluir roteiro' }).then((yes) => {
                    if (yes) void sentinel.deleteScript(script.id).then(() => (setOpen(null), load()), fail)
                  })
                }
              >
                <Trash2 size={14} aria-hidden /> Excluir
              </button>
            </div>
            {script.before && (
              <div className="work-before">
                <strong>Antes de começar</strong>
                <p>{script.before}</p>
              </div>
            )}
            <ol className="manual-steps">
              {script.steps.map(({ action, expected }, index) => (
                <li key={index}>
                  <ResultMark result={null} index={index} />
                  <div>
                    <p>{action}</p>
                    {expected && <p className="hint">Esperado: {expected}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
        {work && (
          <section className="bug-detail scroll manual-detail" aria-label="Trabalho concluído">
            <header className="row">
              <div>
                <h2>
                  {work.title} {work.kind === 'roteiro' && stateBadge(work)}
                </h2>
                <p className="hint">
                  {work.kind === 'roteiro' ? 'Roteiro' : 'Sessão exploratória'}, {when(work.startedAt)}, {minutesBetween(work.startedAt, work.finishedAt!)} min
                  {work.kind === 'sessao' && ` de ${work.minutes} min`}
                  {work.environment && `, ${work.environment}`}
                </p>
              </div>
              <button className="icon" aria-label="Fechar" onClick={() => setOpen(null)}>
                <X size={16} />
              </button>
            </header>
            <div className="row wrap">
              {work.kind === 'roteiro' && scripts.some(({ id }) => id === work.script) && (
                <button disabled={active !== null} onClick={() => start(() => sentinel.startScript(work.script))}>
                  <Play size={14} aria-hidden /> Executar de novo
                </button>
              )}
              <button onClick={() => void sentinel.manualText(work.id).then((text) => sentinel.copyText(text)).then(() => notify({ kind: 'ok', text: 'Resumo copiado em Markdown.' }), fail)}>
                <Copy size={14} aria-hidden /> Copiar resumo
              </button>
              <button onClick={() => void sentinel.exportManual(work.id).then((file) => file && notify({ kind: 'ok', text: `Resumo salvo em ${file}` }), fail)}>
                <Download size={14} aria-hidden /> Exportar
              </button>
              <button
                className="danger"
                onClick={() =>
                  void confirmAction({ title: 'Excluir este registro?', text: 'Os resultados, as notas e as telas serão apagados deste computador. Os bugs continuam.', action: 'Excluir registro' }).then((yes) => {
                    if (yes) void sentinel.deleteManual(work.id).then(() => (setOpen(null), load()), fail)
                  })
                }
              >
                <Trash2 size={14} aria-hidden /> Excluir
              </button>
            </div>
            {work.kind === 'roteiro' ? (
              <ol className="manual-steps">
                {work.steps.map(({ action, expected, result, note }, index) => (
                  <li key={index}>
                    <ResultMark result={result} index={index} />
                    <div>
                      <p>{action}</p>
                      {expected && <p className="hint">Esperado: {expected}</p>}
                      {(result === null || note) && (
                        <p className={result === 'falhou' ? 'error-text' : 'hint'}>
                          {result ? RESULT_LABEL[result] : 'Sem resultado'}
                          {note && `: ${note}`}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <>
                {work.summary && <p className="manual-summary">{work.summary}</p>}
                <Notes session={work} />
              </>
            )}
            <WorkBugs work={work} bugs={bugs} openBug={openBug} />
            {work.kind === 'sessao' && (
              <>
                <Lines title="Chamadas com falha" lines={work.calls} />
                <Lines title="Páginas visitadas" lines={work.pages} />
              </>
            )}
          </section>
        )}
      </div>
    </div>
  )
}

const counted = (bugs: number) => (bugs === 1 ? '1 bug' : `${bugs} bugs`)

function WorkBugs({ work, bugs, openBug }: { work: ManualWork; bugs: Bug[]; openBug: (id: number) => void }) {
  const known = bugsOf(work).flatMap(({ id, step }) => bugs.filter((bug) => bug.id === id).map((bug) => ({ bug, step })))
  if (!known.length) return null
  return (
    <section>
      <h3>Bugs</h3>
      <ul className="manual-lines">
        {known.map(({ bug, step }) => (
          <li key={bug.id}>
            <button className="link" onClick={() => openBug(bug.id)}>
              Bug {bug.id}: {bug.title}
            </button>
            {step !== undefined && <small> no passo {step + 1}</small>}
          </li>
        ))}
      </ul>
    </section>
  )
}

const Lines = ({ title, lines }: { title: string; lines: string[] }) =>
  lines.length > 0 && (
    <section>
      <h3>{title}</h3>
      <ul className="manual-lines">
        {lines.map((line) => (
          <li key={line}>
            <code>{line}</code>
          </li>
        ))}
      </ul>
    </section>
  )

function SessionForm({ start, close }: { start: (goal: string, minutes: number) => void; close: () => void }) {
  const [goal, setGoal] = useState('')
  const [minutes, setMinutes] = useState(60)
  return (
    <form
      className="bug-detail scroll manual-detail"
      aria-label="Nova sessão exploratória"
      onSubmit={(event) => {
        event.preventDefault()
        start(goal, minutes)
      }}
    >
      <header className="row">
        <h2>Nova sessão exploratória</h2>
        <button type="button" className="icon" aria-label="Fechar" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <label>
        Objetivo
        <textarea rows={3} autoFocus required value={goal} placeholder="Explorar o carrinho com cupons vencidos para achar cobranças erradas" onChange={({ target }) => setGoal(target.value)} />
      </label>
      <label>
        Tempo
        <select value={minutes} onChange={({ target }) => setMinutes(Number(target.value))}>
          {SESSION_MINUTES.map((item) => (
            <option key={item} value={item}>
              {item} minutos
            </option>
          ))}
        </select>
      </label>
      <p className="hint">Você navega no embutido e anota ao lado. As páginas, as chamadas com falha e os bugs relatados entram sozinhos no resumo.</p>
      <div className="row">
        <button className="primary" disabled={!goal.trim()}>
          <Play size={14} aria-hidden /> Começar
        </button>
      </div>
    </form>
  )
}

function ScriptEditor({ initial, features, title, save, cancel }: { initial: ScriptText; features: string[]; title: string; save: (text: ScriptText) => void; cancel: () => void }) {
  const start = { feature: initial.feature, title: initial.title, before: initial.before, steps: initial.steps }
  const [text, setText] = useState<ScriptText>(start)
  useUnsaved('o roteiro', JSON.stringify(text) !== JSON.stringify(start))
  const patch = (next: Partial<ScriptText>) => setText({ ...text, ...next })
  const change = (index: number, next: Partial<ScriptText['steps'][number]>) => patch({ steps: text.steps.with(index, { ...text.steps[index]!, ...next }) })
  const swap = (index: number, other: number) => patch({ steps: text.steps.with(index, text.steps[other]!).with(other, text.steps[index]!) })
  return (
    <form
      className="bug-detail scroll manual-detail"
      aria-label={title}
      onSubmit={(event) => {
        event.preventDefault()
        save(text)
      }}
    >
      <header className="row">
        <h2>{title}</h2>
      </header>
      <label>
        Nome
        <input autoFocus required maxLength={200} value={text.title} placeholder="Comprar com cupom vencido" onChange={({ target }) => patch({ title: target.value })} />
      </label>
      <label>
        Funcionalidade
        <input list="funcionalidades-manuais" maxLength={120} value={text.feature} placeholder="Carrinho" onChange={({ target }) => patch({ feature: target.value })} />
      </label>
      <datalist id="funcionalidades-manuais">
        {features.map((feature) => (
          <option key={feature} value={feature} />
        ))}
      </datalist>
      <label>
        Antes de começar
        <textarea rows={2} value={text.before} placeholder="Usuário com um produto no carrinho" onChange={({ target }) => patch({ before: target.value })} />
      </label>
      <h3>Passos</h3>
      <ol className="manual-edit">
        {text.steps.map((step, index) => (
          <li key={index}>
            <i className="work-mark">{index + 1}</i>
            <textarea rows={2} aria-label={`O que fazer no passo ${index + 1}`} placeholder="O que fazer" value={step.action} onChange={({ target }) => change(index, { action: target.value })} />
            <textarea rows={2} aria-label={`Resultado esperado do passo ${index + 1}`} placeholder="Resultado esperado" value={step.expected} onChange={({ target }) => change(index, { expected: target.value })} />
            <div className="row">
              <button type="button" className="icon" aria-label={`Subir o passo ${index + 1}`} disabled={index === 0} onClick={() => swap(index, index - 1)}>
                <ArrowUp size={14} />
              </button>
              <button type="button" className="icon" aria-label={`Descer o passo ${index + 1}`} disabled={index === text.steps.length - 1} onClick={() => swap(index, index + 1)}>
                <ArrowDown size={14} />
              </button>
              <button type="button" className="icon" aria-label={`Remover o passo ${index + 1}`} disabled={text.steps.length === 1} onClick={() => patch({ steps: text.steps.toSpliced(index, 1) })}>
                <Trash2 size={14} />
              </button>
            </div>
          </li>
        ))}
      </ol>
      <div className="row">
        <button type="button" onClick={() => patch({ steps: [...text.steps, { action: '', expected: '' }] })}>
          <Plus size={14} aria-hidden /> Adicionar passo
        </button>
      </div>
      <div className="row">
        <button className="primary">Salvar roteiro</button>
        <button type="button" onClick={cancel}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
