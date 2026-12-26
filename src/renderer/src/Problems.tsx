import { Bug as BugIcon, ChevronRight, CircleCheck, CircleX, TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'
import { reportsOf } from '../../shared/bug-merge'
import { expandStep, findMethod, type Method } from '../../shared/methods'
import { acceptedNow, localDay, sameAccepted, levelLabel, kindOf, PROBLEM_KINDS, type Problem, type ProblemKind, type ProblemElement } from '../../shared/problems'
import type { SecurityCheck } from '../../shared/security'
import { findsProblems, type AccessibilityCheck, type TestCase } from '../../shared/steps'
import type { Bug } from '../../shared/types'
import { messageOf, sentinel } from './bridge'
import { baseDate } from './SecurityPanel'
import { Badge } from './ui/Badge'
import { confirmAction, Modal } from './ui/Dialog'
import type { Notice } from './App'

const TITLE: Record<ProblemKind, string> = { acessibilidade: 'Problemas de acessibilidade', seguranca: 'Problemas de segurança' }
const ACTION = { acessibilidade: 'ver-acessibilidade', seguranca: 'ver-seguranca' } as const
const elementCount = (total: number) => (total === 1 ? '1 elemento' : `${total} elementos`)
const day = (date: string) => date.split('-').reverse().join('/')
const SHOWN = 5

interface Props {
  test: TestCase
  methods: Method[]
  bugs: Bug[]
  busy: boolean
  /** Nome de quem usa o aplicativo, quando o Git o conhece. */
  person: string
  report: (index: number) => void
  openBug: (id: number) => void
  replace: (test: TestCase) => void
  /** O aceite em um fluxo muda outros testes. */
  reload: () => Promise<void>
  notify: (notice: Notice | null) => void
}

type Item = Problem & { index: number }

/** O que as verificações da última execução encontraram, com ou sem falha. */
export function Problems(props: Props) {
  return PROBLEM_KINDS.map((kind) => <KindProblems key={kind} kind={kind} {...props} />)
}

function KindProblems({ kind,  test, methods, bugs, busy, person, report, openBug, replace, reload, notify }: Props & { kind: ProblemKind }) {
  const [accepting, setAccepting] = useState<Item | null>(null)
  const run = test.lastRun
  const pages = run?.checked?.filter((item) => kindOf(item) === kind) ?? []
  if (!run || !pages.length) return null
  const items: Item[] = (run.problems ?? []).map((problem, index) => ({ ...problem, index })).filter((item) => kindOf(item) === kind)
  const stepOf = ({ step, part }: Pick<Problem, 'step' | 'part'>): AccessibilityCheck | SecurityCheck | null => {
    const outer = test.steps[step]
    const leaf = outer?.action === 'usar' ? findMethod(methods, outer.method) && expandStep(outer, methods)[part ?? -1] : outer
    return findsProblems(leaf ?? undefined) && leaf!.action === ACTION[kind] ? (leaf as AccessibilityCheck | SecurityCheck) : null
  }
  const checks = pages.flatMap((item) => stepOf(item) ?? [])
  const limits = [...new Set(checks.map(({ impact }) => levelLabel(kind, impact)))]
  const levels = [...new Set(checks.flatMap((check) => ('level' in check ? check.level : [])))]
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const after = async (next: TestCase, inFlow: boolean, text: string) => {
    replace(next)
    if (inFlow) await reload()
    notify({ kind: 'ok', text })
  }
  const reject = async (item: Item) => {
    const yes = await confirmAction({
      title: 'Deixar de aceitar?',
      text: `"${item.title}" volta a derrubar o teste a partir da próxima execução, se for da gravidade do limite.`,
      action: 'Deixar de aceitar',
      safe: true,
    })
    if (!yes) return
    await sentinel
      .rejectProblem(test.id, item.index)
      .then((next) => after(next, item.part !== undefined, 'O problema não está mais aceito. Execute o teste para conferir.'))
      .catch(fail)
  }
  const detail = (item: Item, open: boolean) => (
    <ProblemItem
      key={`${run.startedAt} ${item.index}`}
      item={item}
      open={open}
      busy={busy}
      pending={acceptedNow(item, stepOf(item)?.accepted, localDay(new Date()))}
      bugs={bugs.filter((bug) => reportsOf(bug).some(({ evidence, title }) => evidence.test?.rule === item.rule || title === item.title))}
      report={() => report(item.index)}
      accept={() => setAccepting(item)}
      openBug={openBug}
    />
  )
  const failing = items.filter(({ state }) => state === 'falha')
  const below = items.filter(({ state }) => state === 'abaixo')
  const accepted = items.filter(({ state }) => state === 'aceito')
  return (
    <section className="problems" aria-label={TITLE[kind]}>
      <header>
        <h3>{TITLE[kind]}</h3>
        <p className="hint">
          Conferido em {[...new Set(pages.map(({ url }) => pathOf(url)))].join(' e ')}
          {kind === 'acessibilidade' ? (
            <>
              {levels.length > 0 && `, nível ${levels.join(' e ')} da WCAG`}, no estado em que o teste deixou a página. A verificação automática
              encontra só parte dos problemas. Percorra também pelo teclado e com leitor de tela.
            </>
          ) : (
            <>
              , só lendo o que a página já enviou, sem atacar o site. Corrigir tudo aqui não prova que o site é seguro. Valores de cookies, senhas e
              tokens aparecem ocultos.{pages[0]?.base && ` Base de bibliotecas de ${baseDate(pages[0].base)}.`}
            </>
          )}
        </p>
      </header>
      {items.length === 0 && (
        <p className="pgroup none">
          <CircleCheck size={15} className="ok-text" aria-hidden /> Nenhum problema encontrado. Isso não prova que {kind === 'acessibilidade' ? 'a página é acessível' : 'o site é seguro'}.
        </p>
      )}
      {failing.length > 0 && (
        <div className="pgroup">
          <h4>
            <CircleX size={15} className="error-text" aria-hidden /> Fazem o teste falhar <small>{failing.length}</small>
          </h4>
          {failing.map((item, index) => detail(item, index === 0))}
        </div>
      )}
      {below.length > 0 && (
        <details className="pgroup" open={failing.length === 0}>
          <summary>
            <ChevronRight size={14} aria-hidden /> Abaixo do limite{' '}
            <small>
              {below.length}, só para você saber.{limits.length === 1 && ` O passo falha a partir de ${limits[0]}.`}
            </small>
          </summary>
          {below.map((item) => detail(item, false))}
        </details>
      )}
      {accepted.length > 0 && (
        <details className="pgroup" open>
          <summary>
            <ChevronRight size={14} aria-hidden /> Aceitos{' '}
            <small>
              {accepted.length}, {accepted.length === 1 ? 'não derruba' : 'não derrubam'} o teste
            </small>
          </summary>
          {accepted.map((item) => (
            <div key={item.index} className="pb flat">
              <LevelBadge kind={item.kind} level={item.level} />
              <div>
                <strong>{item.title}</strong>
                <p>"{item.accepted?.reason}"</p>
                <small>
                  Aceito por {item.accepted?.by} em {day(item.accepted?.at ?? '')}
                  {item.accepted?.until && `, vale até ${day(item.accepted.until)}`}
                  {kind === 'acessibilidade' && `, ${elementCount(item.total)}`}
                </small>
              </div>
              {stepOf(item)?.accepted?.some((known) => sameAccepted(known, item.accepted)) ? (
                <button className="link" disabled={busy} aria-label={`Deixar de aceitar: ${item.title}`} onClick={() => void reject(item)}>
                  Deixar de aceitar
                </button>
              ) : (
                <small>Não está mais aceito</small>
              )}
            </div>
          ))}
        </details>
      )}
      {accepting && (
        <AcceptDialog
          item={accepting}
          person={person}
          inFlow={accepting.part !== undefined}
          close={() => setAccepting(null)}
          accept={async (why) => {
            const next = await sentinel.acceptProblem(test.id, accepting.index, why)
            setAccepting(null)
            await after(next, accepting.part !== undefined, 'Problema aceito. Execute o teste para conferir.')
          }}
        />
      )}
    </section>
  )
}

/** Só o caminho: o servidor já aparece no cabeçalho do teste. */
function pathOf(url: string): string {
  const parsed = URL.parse(url)
  return parsed && /^https?:$/.test(parsed.protocol) ? parsed.pathname : url
}

const LevelBadge = ({ kind, level }: Pick<Problem, 'kind' | 'level'>) => (
  <Badge tone={level === 'critico' || level === 'serio' ? 'erro' : 'aviso'} icon={level === 'critico' || level === 'serio' ? X : TriangleAlert}>
    {levelLabel(kind, level)}
  </Badge>
)

function ProblemItem({
  item,
  open,
  busy,
  pending,
  bugs,
  report,
  accept,
  openBug,
}: {
  item: Item
  open: boolean
  busy: boolean
  /** Aceito depois desta execução. */
  pending: boolean
  bugs: Bug[]
  report: () => void
  accept: () => void
  openBug: (id: number) => void
}) {
  const [all, setAll] = useState(false)
  const fixes = [...new Set(item.elements.flatMap(({ fix }) => fix.split('\n')).filter(Boolean))]
  const elements = all ? item.elements : item.elements.slice(0, SHOWN)
  const hidden = item.elements.length - elements.length
  return (
    <details className="pb" open={open}>
      <summary>
        <ChevronRight size={14} aria-hidden /> <LevelBadge kind={item.kind} level={item.level} /> <span>{item.title}</span>{' '}
        {item.kind === 'acessibilidade' && <small>{elementCount(item.total)}</small>}
      </summary>
      <div className="body">
        <p>{item.why}</p>
        {item.accepted?.until && item.state !== 'aceito' && (
          <p className="warning-text">
            O aceite de {item.accepted.by} venceu em {day(item.accepted.until)}. Motivo: "{item.accepted.reason}".
          </p>
        )}
        <div>
          <span className="lbl">{item.kind === 'seguranca' ? 'Evidência' : item.total === 1 ? 'Elemento' : 'Elementos'}</span>
          <ul className="ev">
            {elements.map((element: ProblemElement, index) => (
              <li key={index}>
                <code>{element.evidence}</code>
                {item.kind === 'acessibilidade' && <small>{element.place}</small>}
              </li>
            ))}
          </ul>
          {hidden > 0 && (
            <button className="link" onClick={() => setAll(true)}>
              {hidden === 1 ? 'Mostrar o restante' : `Mostrar os ${hidden} restantes`}
            </button>
          )}
          {all && item.total > item.elements.length && <small>E mais {item.total - item.elements.length}, que não couberam na lista.</small>}
        </div>
        {fixes.length > 0 && (
          <div>
            <span className="lbl">Como corrigir</span>
            {fixes.slice(0, 5).map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
        <small>
          {item.kind === 'seguranca' ? `Referência: ${item.standard}` : `Regra ${item.rule}${item.standard && `, ${item.standard}`}`}
        </small>
        <div className="row wrap">
          {bugs.map(({ id, title }) => (
            <button key={id} className="link" title={title} onClick={() => openBug(id)}>
              Bug {id}
            </button>
          ))}
          <button disabled={busy} aria-label={`Relatar bug: ${item.title}`} onClick={report}>
            <BugIcon size={14} aria-hidden /> {bugs.length ? 'Relatar outro bug' : 'Relatar bug'}
          </button>
          {pending ? (
            <small>Aceito depois desta execução. Execute o teste para conferir.</small>
          ) : (
            <button disabled={busy} aria-label={`Aceitar este problema: ${item.title}`} onClick={accept}>
              <CircleCheck size={14} aria-hidden /> Aceitar este problema
            </button>
          )}
        </div>
      </div>
    </details>
  )
}

function AcceptDialog({
  item,
  person,
  inFlow,
  close,
  accept,
}: {
  item: Item
  person: string
  inFlow: boolean
  close: () => void
  accept: (why: { reason: string; by: string; until?: string }) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [by, setBy] = useState(person)
  const [until, setUntil] = useState(() => localDay(new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)))
  const [problem, setProblem] = useState<string | null>(null)
  return (
    <Modal title="Aceitar este problema?" close={close}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          accept({ reason, by, ...(until ? { until } : {}) }).catch((error: unknown) => setProblem(messageOf(error)))
        }}
      >
        <p className="row title">
          <LevelBadge kind={item.kind} level={item.level} /> <strong>{item.title}</strong> {item.kind === 'acessibilidade' && <small>{elementCount(item.total)}</small>}
        </p>
        <p className="hint">
          O problema continua no resultado, mas deixa de derrubar {inFlow ? 'os testes que usam este fluxo' : 'este teste'}. Se aparecer em um{' '}
          {item.kind === 'seguranca' ? 'lugar' : 'elemento'} novo, o teste volta a falhar.
        </p>
        <label>
          Motivo (obrigatório)
          <textarea autoFocus rows={3} value={reason} aria-describedby="aceite-motivo" onChange={({ target }) => setReason(target.value)} />
        </label>
        <small id="aceite-motivo">Quem ler o resultado vê este texto. Não escreva senhas nem dados de clientes.</small>
        <div className="two">
          <label>
            Quem aceita
            <input value={by} onChange={({ target }) => setBy(target.value)} />
          </label>
          <label>
            Vale até (opcional)
            <input
              type="date"
              value={until}
              min={localDay(new Date())}
              aria-describedby="aceite-validade"
              onChange={({ target }) => setUntil(target.value)}
            />
          </label>
        </div>
        <small id="aceite-validade">Depois desta data ele volta a derrubar o teste. Vazio, vale até alguém deixar de aceitar.</small>
        {problem && (
          <p className="error-text" role="alert">
            {problem}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button className="primary">Aceitar problema</button>
        </div>
      </form>
    </Modal>
  )
}
