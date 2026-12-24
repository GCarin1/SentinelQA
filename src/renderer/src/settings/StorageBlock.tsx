import { useEffect, useRef, useState } from 'react'
import { fileSize, imagesText, previewText, runsText, screensText, videosText, type Cleaned, type StorageKind, type StorageView, type UnusedSecret } from '../../../shared/storage'
import { messageOf, sentinel } from '../bridge'
import { confirmAction } from '../ui/Dialog'
import { SelectSetting, type BlockProps, type SearchItem } from './common'

/** Quanto cada coisa ocupa, e a limpeza. */
export const storageItems: SearchItem[] = [
  { id: 'limpar-videos', label: 'Vídeos das falhas', words: 'limpar apagar espaço disco tamanho' },
  { id: 'limpar-telas', label: 'Telas das falhas', words: 'limpar apagar espaço disco tamanho imagens' },
  { id: 'limpar-historico', label: 'Histórico de execuções', words: 'limpar apagar espaço disco tamanho' },
  { id: 'limpeza', label: 'Apagar sozinho o que tiver mais de', words: 'limpeza automática prazo dias antigo' },
  { id: 'senhas-sem-uso', label: 'Senhas sem uso', words: 'cofre apagar credencial' },
]

const ROWS: { kind: StorageKind; label: string; title: string; count: (count: number) => string; ask: string; done: string }[] = [
  { kind: 'videos', label: 'Vídeos das falhas', title: 'Limpar os vídeos das falhas?', count: videosText, ask: 'Os testes continuam como estão.', done: 'Vídeos apagados' },
  { kind: 'telas', label: 'Telas das falhas', title: 'Limpar as telas das falhas?', count: imagesText, ask: 'As que já estão em um bug continuam nele.', done: 'Telas apagadas' },
  {
    kind: 'historico',
    label: 'Histórico de execuções',
    title: 'Limpar o histórico de execuções?',
    count: runsText,
    ask: 'A Observabilidade recomeça do zero e os testes instáveis deixam de ser reconhecidos. O gasto do mês com IA continua contado.',
    done: 'Histórico apagado',
  },
]

const PERIODS = [
  { value: 0, label: 'Nunca' },
  { value: 30, label: '30 dias' },
  { value: 90, label: '90 dias' },
  { value: 180, label: '180 dias' },
  { value: 365, label: '1 ano' },
]

const MEASURING = 'Medindo'
const stuck = (what: string, count: number, end: 'o' | 'a') => `${what} ${count === 1 ? `está em uso e não foi apagad${end}. Feche-${end}` : `estão em uso e não foram apagad${end}s. Feche-${end}s`} e tente de novo.`

export function StorageBlock({ settings, reload, notify, openPhone, busy }: BlockProps) {
  const [view, setView] = useState<StorageView | null>(null)
  const [secrets, setSecrets] = useState<UnusedSecret[] | null>(null)
  const [locked, setLocked] = useState('')
  const [working, setWorking] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  const secretsTitle = useRef<HTMLHeadingElement>(null)
  const fail = (error: unknown) => notify({ kind: 'erro', text: messageOf(error) })
  const measure = () => sentinel.storage().then(setView)
  const loadSecrets = () => sentinel.unusedSecrets().then((list) => (setLocked(''), setSecrets(list)), (error) => setLocked(messageOf(error)))
  // O fim de um teste muda os tamanhos.
  useEffect(() => void measure().catch(fail), [busy])
  // Trocar de projeto ou mudar os dados muda o que está em uso.
  useEffect(() => void loadSecrets(), [settings])

  const tell = ({ busy: left, bytes }: Cleaned, done: string, what: string, end: 'o' | 'a' = 'o') =>
    notify(left ? { kind: 'erro', text: stuck(what, left, end) } : { kind: 'ok', text: `${done}: ${fileSize(bytes)} liberados.` })
  /** Uma limpeza por vez, com a tabela medida de novo no fim. */
  const work = (run: () => Promise<unknown>) => {
    setWorking(true)
    void run()
      .then(measure)
      .catch(fail)
      .finally(() => setWorking(false))
  }
  const clean = async ({ kind, title: question, count, ask, done }: (typeof ROWS)[number], { count: items, bytes }: StorageView[StorageKind]) => {
    if (!(await confirmAction({ title: question, text: `${count(items)}${kind === 'historico' ? '' : `, ${fileSize(bytes)}`}. ${ask}`, action: 'Limpar' }))) return
    work(async () => {
      const cleaned = await sentinel.cleanStorage(kind)
      tell(cleaned, done, count(cleaned.busy), kind === 'telas' ? 'a' : 'o')
      // O botão some com a linha vazia.
      title.current?.focus()
    })
  }
  const schedule = async (cleanup: number) => {
    const preview = await sentinel.cleanupPreview(cleanup)
    if (preview.videos.count + preview.telas.count + preview.historico.count > 0) {
      const period = PERIODS.find(({ value }) => value === cleanup)!.label
      if (!(await confirmAction({ title: `Apagar o que tem mais de ${period}?`, text: previewText(preview), action: 'Apagar e manter ligado' }))) return
    }
    work(async () => {
      await sentinel.setSettings({ cleanup })
      await reload()
      const cleaned = await sentinel.cleanOld()
      if (cleaned.count || cleaned.busy) tell(cleaned, 'Limpeza feita', cleaned.busy === 1 ? '1 arquivo' : `${cleaned.busy} arquivos`)
    })
  }
  const forget = async (list: UnusedSecret[]) => {
    const names = new Map<string, number>()
    for (const { label } of list) names.set(label, (names.get(label) ?? 0) + 1)
    const yes = await confirmAction({
      title: list.length === 1 ? 'Apagar esta senha?' : `Apagar estas ${list.length} senhas?`,
      text: 'Se um destes projetos está em outro disco ou o dado existe em outra branch, a senha terá de ser digitada de novo.',
      items: [...names].map(([label, count]) => (count > 1 ? `${label} (${count} senhas)` : label)),
      action: 'Apagar',
    })
    if (!yes) return
    const gone = await sentinel.deleteUnusedSecrets(list.map(({ key }) => key))
    await loadSecrets()
    notify({ kind: 'ok', text: gone === 1 ? 'Senha apagada.' : `${gone} senhas apagadas.` })
    secretsTitle.current?.focus()
  }

  return (
    <>
      <p className="storage-total" ref={title} tabIndex={-1}>
        {view ? (
          <>
            <strong>{fileSize(view.total)}</strong> neste computador
          </>
        ) : (
          MEASURING
        )}
      </p>
      <table className="sources storage">
        <thead>
          <tr>
            <th scope="col">O que é</th>
            <th scope="col">Tamanho</th>
            <th scope="col">Ação</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.kind} id={`limpar-${row.kind}`} tabIndex={-1}>
              <td>{row.label}</td>
              <td>{!view ? MEASURING : view[row.kind].count ? fileSize(view[row.kind].bytes) : 'Nada guardado'}</td>
              <td>
                {view && view[row.kind].count > 0 && (
                  <button aria-label={`Limpar ${row.label.toLowerCase()}`} disabled={busy || working} onClick={() => void clean(row, view[row.kind]).catch(fail)}>
                    Limpar
                  </button>
                )}
              </td>
            </tr>
          ))}
          <tr>
            <td>Capturas dos bugs</td>
            <td>{!view ? MEASURING : view.bugs ? fileSize(view.bugs) : 'Nada guardado'}</td>
            <td className="hint">Saem com o bug</td>
          </tr>
          {view !== null && view.emulator > 0 && (
            <tr>
              <td>Emulador Android</td>
              <td>{fileSize(view.emulator)}</td>
              <td>
                <button onClick={openPhone}>Abrir Aplicativo</button>
              </td>
            </tr>
          )}
          <tr>
            <td>Testes, bugs e outros arquivos</td>
            <td>{view ? fileSize(view.others) : MEASURING}</td>
            <td />
          </tr>
        </tbody>
      </table>
      {busy && <p className="hint">Espere o teste ou o agente terminar para limpar.</p>}
      <SelectSetting
        id="limpeza"
        label="Apagar sozinho o que tiver mais de"
        value={settings.cleanup}
        options={PERIODS}
        disabled={busy}
        waiting={working}
        change={(cleanup) => void schedule(cleanup).catch(fail)}
        hint="Vale para vídeos, telas das falhas e histórico, uma vez por dia. Testes, bugs e telas aprovadas nunca são apagados. Com menos de 180 dias, a Observabilidade perde a comparação de 90 dias com o período anterior."
      />
      <h3 id="senhas-sem-uso" ref={secretsTitle} tabIndex={-1}>
        Senhas sem uso
      </h3>
      <p className="hint">Senhas de projetos e dados que não foram encontrados neste computador.</p>
      {locked ? (
        <p className="warning-text">{locked}</p>
      ) : (
        secrets && (
          <div className="row wrap">
            <span>{secrets.length === 0 ? 'Nenhuma senha sem uso.' : secrets.length === 1 ? '1 senha sem uso' : `${secrets.length} senhas sem uso`}</span>
            {secrets.length > 0 && (
              <button onClick={() => void forget(secrets).catch(fail)}>
                Ver e apagar
              </button>
            )}
          </div>
        )
      )}
    </>
  )
}
