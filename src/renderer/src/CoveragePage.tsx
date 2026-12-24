import { Bot, ClipboardCheck, Link2, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { addCovers, coverageOf, suggestTests, withoutCover, type Cover, type RuleState } from '../../shared/coverage'
import type { KnowledgeDoc } from '../../shared/knowledge'
import { plain } from '../../shared/network'
import type { TestCase } from '../../shared/steps'
import type { Notice } from './App'
import { messageOf, sentinel } from './bridge'
import { useTip } from './shortcuts'
import { StatusIcon, type Tone } from './ui/Badge'
import { Chips } from './ui/Chips'
import { EmptyState, Skeleton } from './ui/EmptyState'

const STATES: Record<RuleState, { label: string; tone: Tone }> = {
  'sem-teste': { label: 'Sem teste', tone: 'aviso' },
  falhou: { label: 'Falhou', tone: 'erro' },
  'nao-executado': { label: 'Não executado', tone: 'neutro' },
  passou: { label: 'Passou', tone: 'ok' },
}
const ORDER: RuleState[] = ['passou', 'falhou', 'nao-executado', 'sem-teste']

interface Props {
  notify: (notice: Notice | null) => void
  openTest: (id: number) => void
  goToKnowledge: () => void
  /** Leva um pedido pronto para o agente. */
  askAgent: (goal: string) => void
}

export function CoveragePage({ notify, openTest, goToKnowledge, askAgent }: Props) {
  const tip = useTip()
  const [docs, setDocs] = useState<KnowledgeDoc[] | null>(null)
  const [tests, setTests] = useState<TestCase[]>([])
  const [chosen, setChosen] = useState('')
  const [state, setState] = useState<RuleState | ''>('')
  const [search, setSearch] = useState('')
  /** Regra em que a pessoa está escolhendo um teste. */
  const [linking, setLinking] = useState<string | null>(null)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  useEffect(() => {
    Promise.all([sentinel.listKnowledge(), sentinel.listTests()])
      .then(([knowledge, list]) => {
        setTests(list)
        setDocs(knowledge)
      })
      .catch(fail)
  }, [])

  if (!docs) return <Skeleton />
  const all = coverageOf(docs, tests).filter(({ rules, lost }) => rules.length + lost.length > 0)
  if (all.length === 0) {
    return (
      <EmptyState
        Icon={ClipboardCheck}
        title="Nenhuma regra para acompanhar"
        text="Importe uma especificação em Conhecimento. As regras dela aparecem aqui, com o teste que confere cada uma."
      >
        <button className="primary" onClick={goToKnowledge}>
          Abrir Conhecimento
        </button>
      </EmptyState>
    )
  }
  const doc = all.find(({ title }) => title === chosen) ?? all[0]!
  const count = (rules: typeof doc.rules, wanted: RuleState) => rules.filter((rule) => rule.state === wanted).length
  const rules = doc.rules.filter((rule) => (!state || rule.state === state) && plain(rule.text).includes(plain(search.trim())))
  const setCovers = (test: TestCase, covers: Cover[]) =>
    sentinel
      .setCovers(test.id, covers)
      .then((next) => setTests((list) => list.map((item) => (item.id === next.id ? next : item))))
      .catch(fail)

  return (
    <div className="split coverage">
      <nav className="subnav scroll" aria-label="Documentos">
        <h2>Cobertura</h2>
        {all.map(({ title, rules: items }) => (
          <button key={title} aria-current={title === doc.title ? 'true' : undefined} onClick={() => setChosen(title)}>
            <span>{title}</span>
            <small>
              {items.length - count(items, 'sem-teste')} de {items.length}
            </small>
          </button>
        ))}
      </nav>
      <section className="coverage-body scroll">
        <header>
          <h2>{doc.title}</h2>
          <p className="hint">
            {doc.rules.length - count(doc.rules, 'sem-teste')} de {doc.rules.length} regras têm teste. As regras são tiradas do documento:
            itens de lista, cenários, operações de API e frases com "deve", "não pode" ou "obrigatório".
          </p>
          <div className="rule-meter" aria-hidden>
            {ORDER.map((item) => (
              <i key={item} className={item} style={{ flexGrow: count(doc.rules, item) }} />
            ))}
          </div>
          <div className="row wrap" role="group" aria-label="Filtrar por situação">
            <Chips
              label="Situação"
              options={[
                { id: '' as RuleState | '', label: 'Todas', count: doc.rules.length },
                ...ORDER.map((id) => ({ id, label: STATES[id].label, count: count(doc.rules, id), tone: STATES[id].tone })),
              ]}
              value={state}
              change={setState}
            />
            <label className="search">
              <Search size={14} aria-hidden />
              <input
                type="search"
                {...tip('Buscar', 'buscar')}
                aria-label="Buscar regras"
                placeholder="Buscar regras"
                value={search}
                onChange={({ target }) => setSearch(target.value)}
              />
            </label>
          </div>
        </header>
        <ul className="rules">
          {rules.map(({ text, tests: linked, state: current }) => {
            // Comparar com todos os testes é caro: só a regra em ligação precisa.
            const suggested = linking === text ? suggestTests(text, tests) : []
            const free = linking === text ? [...suggested, ...tests.filter((test) => !suggested.includes(test))].filter((test) => !linked.includes(test)) : []
            return (
              <li key={text}>
                <StatusIcon tone={STATES[current].tone} />
                <div>
                  <p>{text}</p>
                  <small>{STATES[current].label}</small>
                  {linked.map((test) => (
                    <div key={test.id} className="row linked">
                      <button className="link" onClick={() => openTest(test.id)}>
                        {test.name}
                      </button>
                      <button
                        className="icon"
                        aria-label={`Desligar ${test.name}`}
                        title="Desligar este teste da regra"
                        onClick={() => void setCovers(test, withoutCover(test.covers ?? [], { doc: doc.title, rule: text }))}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                  {linking === text && (
                    <select
                      autoFocus
                      aria-label="Teste que confere esta regra"
                      value=""
                      onBlur={() => setLinking(null)}
                      onChange={({ target }) => {
                        const test = tests.find(({ id }) => id === Number(target.value))
                        setLinking(null)
                        if (test) void setCovers(test, addCovers(test.covers ?? [], [{ doc: doc.title, rule: text }]))
                      }}
                    >
                      <option value="">Escolha o teste</option>
                      {free.map((test) => (
                        <option key={test.id} value={test.id}>
                          {suggested.includes(test) ? 'Parecido: ' : ''}
                          {test.name}, nº {test.id}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="row wrap">
                {linking !== text && current === 'sem-teste' && (
                  <button onClick={() => askAgent(`Crie um teste que confira esta regra do documento "${doc.title}":\n${text}`)}>
                    <Bot size={14} aria-hidden /> Pedir ao agente
                  </button>
                )}
                {linking !== text && linked.length < tests.length && (
                  <button onClick={() => setLinking(text)}>
                    <Link2 size={14} aria-hidden /> Ligar teste
                  </button>
                )}
                </div>
              </li>
            )
          })}
          {rules.length === 0 && <li className="hint">Nenhuma regra com este filtro.</li>}
        </ul>
        {doc.lost.length > 0 && (
          <section>
            <h3>Regras que mudaram no documento</h3>
            <p className="hint">Estes testes estavam ligados a um texto que o documento não tem mais. Ligue ao texto novo ou desligue.</p>
            <ul className="rules">
              {doc.lost.map(({ rule, test }) => (
                <li key={`${test.id} ${rule}`}>
                  <StatusIcon tone="aviso" />
                  <div>
                    <p>{rule}</p>
                    <button className="link" onClick={() => openTest(test.id)}>
                      {test.name}
                    </button>
                  </div>
                  <button onClick={() => void setCovers(test, withoutCover(test.covers ?? [], { doc: doc.title, rule }))}>Desligar</button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </section>
    </div>
  )
}
