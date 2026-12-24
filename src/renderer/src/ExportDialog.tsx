import { FolderOpen } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { AUTOMATION_LABEL, AUTOMATION_TARGETS, type AutomationExport, type AutomationTarget } from '../../shared/automation'
import { messageOf, sentinel } from './bridge'
import { Modal } from './ui/Dialog'
import type { Notice } from './App'

type Choice = 'playwright-typescript' | AutomationTarget
const ABOUT: Record<Choice, string> = {
  'playwright-typescript': 'Um arquivo por teste, com o Gherkin ao lado. Faz tudo o que o SentinelQA faz.',
  'playwright-python': 'Projeto com pytest e fluxos separados.',
  'selenium-python': 'Projeto com pytest, no Google Chrome.',
  'selenium-ruby': 'Projeto com RSpec, no Google Chrome.',
  cypress: 'Projeto com um arquivo por teste.',
  robot: 'Projeto com palavras-chave em português e a SeleniumLibrary.',
}
const CHOICES: Choice[] = ['playwright-typescript', ...AUTOMATION_TARGETS]
const labelOf = (choice: Choice) => (choice === 'playwright-typescript' ? 'TypeScript com Playwright' : AUTOMATION_LABEL[choice])
const tests = (count: number) => (count === 1 ? '1 teste' : `${count} testes`)

/** A última escolha vale enquanto o aplicativo está aberto. */
let last: Choice = 'playwright-typescript'

/** Escolhe em que linguagem os testes saem e mostra o que não foi junto. */
export function ExportDialog({ ids, close, notify }: { ids: number[]; close: () => void; notify: (notice: Notice) => void }) {
  const [choice, setChoice] = useState(last)
  const [working, setWorking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [result, setResult] = useState<AutomationExport | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    last = choice
    setWorking(true)
    setProblem(null)
    try {
      if (choice === 'playwright-typescript') {
        const place = ids.length === 1 ? await sentinel.exportTest(ids[0]!) : await sentinel.exportTests(ids)
        if (!place) return
        notify({ kind: 'ok', text: `${ids.length === 1 ? 'Teste exportado' : `${ids.length} testes exportados`} em ${place}` })
        close()
        return
      }
      const done = await sentinel.exportAutomation(choice, ids)
      if (!done) return
      if (done.skipped.length || done.left.length) return setResult(done)
      notify({ kind: 'ok', text: `${done.exported === 1 ? 'Teste exportado' : `${done.exported} testes exportados`} em ${done.dir}` })
      close()
    } catch (error) {
      setProblem(messageOf(error))
    } finally {
      setWorking(false)
    }
  }

  if (result)
    return (
      <Modal title={`${tests(result.exported)} em ${labelOf(choice)}`} close={close}>
        <p className="hint">A pasta é {result.dir}. O README dela diz como rodar.</p>
        <div className="scroll export-result">
          {result.skipped.length > 0 && (
            <>
              <h3>Saíram, mas são pulados</h3>
              <ul>
                {result.skipped.map(({ name, reason }, index) => (
                  <li key={index}>
                    <strong>{name}</strong>
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {result.left.length > 0 && (
            <>
              <h3>Ficaram de fora, por serem de aplicativo Android</h3>
              <ul>
                {result.left.map((name, index) => (
                  <li key={index}>
                    <strong>{name}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className="row end">
          <button className="primary" autoFocus onClick={close}>
            Fechar
          </button>
        </div>
      </Modal>
    )
  return (
    <Modal title={`Exportar ${tests(ids.length)}`} close={close}>
      <form onSubmit={submit}>
        <fieldset className="export-choices" disabled={working}>
          <legend>Linguagem e ferramenta</legend>
          {CHOICES.map((item) => (
            <label key={item}>
              <input type="radio" name="linguagem" checked={choice === item} onChange={() => setChoice(item)} />
              <span>
                <strong>{labelOf(item)}</strong>
                <small>{ABOUT[item]}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="hint">As senhas não vão no código. Cada pessoa preenche as suas no próprio computador.</p>
        {problem && (
          <p className="error-text" role="alert">
            {problem}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button className="primary" disabled={working}>
            <FolderOpen size={14} aria-hidden /> {working ? 'Exportando' : 'Escolher a pasta'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
