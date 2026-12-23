import { Download, LoaderCircle, MonitorSmartphone, Power, Trash2, X } from 'lucide-react'
import type { EmulatorState } from '../../shared/android'
import { sentinel } from './bridge'
import { confirmAction } from './ui/Dialog'
import { EmptyState } from './ui/EmptyState'

type Act = (work: Promise<unknown>) => Promise<boolean>

export async function removeEmulator(act: Act): Promise<void> {
  const yes = await confirmAction({
    title: 'Remover o emulador deste computador?',
    text: 'Os aplicativos instalados nele e os dados deles serão perdidos. Para usar de novo, será preciso baixar tudo outra vez.',
    action: 'Remover',
  })
  if (yes) await act(sentinel.emulatorRemove())
}

/** O emulador está ocupando a pessoa: baixando, ligando ou desligando. */
export const emulatorWorking = ({ step }: EmulatorState) => !['indisponivel', 'ausente', 'desligado', 'ligado'].includes(step)

export function EmulatorProgress({ emulator, act }: { emulator: EmulatorState; act: Act }) {
  const { step, percent } = emulator
  if (step === 'baixando' || step === 'instalando') {
    const text = step === 'baixando' ? 'Baixando' : 'Instalando'
    return (
      <EmptyState
        Icon={MonitorSmartphone}
        title="Preparando o emulador"
        text="Você pode usar o resto do SentinelQA enquanto isso. Se interromper, o download continua depois de onde parou."
      >
        <div className="update-progress" role="progressbar" aria-label={`${text} o emulador`} aria-valuenow={percent}>
          <div style={{ width: `${percent}%` }} />
          <span>
            {text}, {percent}%
          </span>
        </div>
        <button onClick={() => void act(sentinel.emulatorCancel())}>
          <X size={15} aria-hidden /> Interromper
        </button>
      </EmptyState>
    )
  }
  return (
    <EmptyState
      Icon={MonitorSmartphone}
      title={step === 'ligando' ? 'Ligando o emulador' : 'Desligando o emulador'}
      text={
        step === 'ligando'
          ? 'Na primeira vez, o Android leva alguns minutos para se preparar. Depois, ele liga bem mais rápido.'
          : 'Ele guarda o estado atual para ligar mais rápido depois.'
      }
    >
      <p className="row center" role="status">
        <LoaderCircle size={15} className="spin" aria-hidden /> Aguarde
      </p>
      {step === 'ligando' && <button onClick={() => void act(sentinel.emulatorTurnOff())}>Cancelar</button>}
    </EmptyState>
  )
}

/** A alternativa para quem não tem um celular por perto. */
export function EmulatorOffer({ emulator, act }: { emulator: EmulatorState; act: Act }) {
  const { step, problem, virtualization } = emulator
  if (step === 'indisponivel' || step === 'ligado') return null
  return (
    <section className="emulator-offer" aria-label="Emulador">
      <h3>Sem um celular?</h3>
      {virtualization ? (
        <>
          <p role="alert">O emulador precisa da virtualização do Windows, que está desligada.</p>
          <ol className="guide">
            <li>Abra os Recursos do Windows e marque Plataforma do Hipervisor do Windows.</li>
            <li>Reinicie o computador e volte aqui.</li>
            <li>Se continuar assim, ligue a virtualização na BIOS.</li>
          </ol>
          <p className="hint">É preciso ser administrador. Em um computador da empresa, peça ao suporte.</p>
          <button onClick={() => void act(sentinel.emulatorFeatures())}>Abrir Recursos do Windows</button>
        </>
      ) : (
        problem && <p role="alert">{problem}</p>
      )}
      {step === 'ausente' ? (
        <>
          <button onClick={() => void act(sentinel.emulatorInstall())}>
            <Download size={15} aria-hidden /> {virtualization ? 'Conferir de novo' : 'Baixar o emulador'}
          </button>
          {!virtualization && (
            <p className="hint">
              É o emulador oficial do Google, com Android 13. O download tem 2,2 GB, e o disco precisa de 15 GB livres. Ao baixar, você
              aceita a{' '}
              <button className="link" onClick={() => void act(sentinel.androidTerms())}>
                licença do Android SDK
              </button>
              .
            </p>
          )}
        </>
      ) : (
        <div className="row center">
          <button className="primary" onClick={() => void act(sentinel.emulatorTurnOn())}>
            <Power size={15} aria-hidden /> {virtualization || problem ? 'Tentar de novo' : 'Ligar o emulador'}
          </button>
          <button onClick={() => void removeEmulator(act)}>
            <Trash2 size={15} aria-hidden /> Remover
          </button>
        </div>
      )}
    </section>
  )
}
