import { useEffect, useState } from 'react'
import { EFFORTS, modelLabel, NO_IDE_MODEL, type Effort, type IdeModel } from '../../shared/ide-model'
import { ideName } from '../../shared/ide'
import { messageOf, sentinel } from './bridge'

const EXAMPLE: Record<string, string> = { cursor: 'claude-opus-5', claude: 'opus', vscode: 'O nome que aparece no seletor do chat' }
const numberOf = (text: string): number | null => (text.trim() ? Number(text.replace(',', '.')) : null)

/** Modelo, esforço, contexto e preço que uma IDE usa nos pedidos do aplicativo. */
export function IdeModelForm({ client, models }: { client: string; models: string[] }) {
  const [saved, setSaved] = useState<IdeModel | null>(null)
  const [draft, setDraft] = useState(NO_IDE_MODEL)
  const [prices, setPrices] = useState(['', ''])
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const show = (choice: IdeModel) => {
    setSaved(choice)
    setDraft(choice)
    setPrices([choice.priceIn, choice.priceOut].map((price) => (price === null ? '' : String(price).replace('.', ','))))
  }
  useEffect(() => {
    let gone = false
    void sentinel.getSettings().then(({ ideModels }) => gone || show(ideModels[client] ?? NO_IDE_MODEL))
    return () => void (gone = true)
  }, [])
  if (!saved) return null

  const name = ideName(client)
  const save = async () => {
    try {
      const { ideModels } = await sentinel.getSettings()
      const next = await sentinel.setSettings({
        ideModels: { ...ideModels, [client]: { ...draft, priceIn: numberOf(prices[0]!), priceOut: numberOf(prices[1]!) } },
      })
      show(next.ideModels[client]!)
      setNote({ ok: true, text: 'Salvo. Vale a partir do próximo pedido.' })
    } catch (error) {
      setNote({ ok: false, text: messageOf(error) })
    }
  }
  const list = `modelos-${client}`
  return (
    <details className="ide-model">
      <summary>Trocar o modelo: {modelLabel(client, saved)}</summary>
      {/* Esta escolha pode aparecer dentro de outro formulário, então não é um. */}
      <div>
        <label>
          Modelo
          <input
            value={draft.model}
            list={list}
            placeholder={EXAMPLE[client]}
            onChange={({ target }) => setDraft({ ...draft, model: target.value })}
          />
        </label>
        <datalist id={list}>
          {[...new Set(models)].map((id) => (
            <option key={id} value={id} />
          ))}
        </datalist>
        <label>
          Esforço
          <select
            value={draft.effort}
            disabled={!draft.model.trim()}
            onChange={({ target }) => setDraft({ ...draft, effort: target.value as Effort })}
          >
            {Object.entries(EFFORTS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {client === 'cursor' && (
          <label>
            Contexto
            <input
              value={draft.context}
              disabled={!draft.model.trim()}
              placeholder="O padrão do modelo, ou 300k"
              onChange={({ target }) => setDraft({ ...draft, context: target.value })}
            />
          </label>
        )}
        <p className="hint">
          Em branco, vale o modelo do chat. Com um modelo, o SentinelQA cria um agente chamado sentinelqa nas configurações de {name}. O seu
          plano e a sua organização decidem quais modelos estão liberados: se este não estiver, {name} pode usar outro sem avisar o
          SentinelQA.
        </p>
        <div className="prices">
          {['Entrada', 'Saída'].map((label, index) => (
            <label key={label}>
              {label}, US$ por milhão
              <input
                inputMode="decimal"
                value={prices[index]}
                onChange={({ target }) => setPrices(prices.map((price, at) => (at === index ? target.value : price)))}
              />
            </label>
          ))}
        </div>
        <p className="hint">
          {name} não informa o consumo. Com os preços, a Observabilidade estima o custo pelo texto trocado com o aplicativo. O que a IDE
          acrescenta por conta própria não entra, então o valor real é maior.
        </p>
        <button type="button" onClick={() => void save()}>
          Salvar modelo
        </button>
        {note && (
          <p className={note.ok ? 'hint' : 'error-text'} role="status">
            {note.text}
          </p>
        )}
      </div>
    </details>
  )
}
