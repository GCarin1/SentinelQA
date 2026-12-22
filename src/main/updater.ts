import { app, net } from 'electron'
import electronUpdater from 'electron-updater'
import { newestVersion, type Release, type UpdateChannel } from '../shared/version'
import type { UpdateState } from '../shared/types'

const CHECK_EVERY = 4 * 60 * 60 * 1000
const REPOSITORY = 'GCarin1/SentinelQA'

export class Updater {
  state: UpdateState = { status: 'nenhuma', version: null, percent: 0, message: null }

  constructor(
    private emit: (state: UpdateState) => void,
    private channel: () => UpdateChannel,
  ) {}

  start(): void {
    // Fora do app instalado não existe o que atualizar.
    if (!app.isPackaged) return
    const { autoUpdater } = electronUpdater
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = false
    autoUpdater.on('download-progress', ({ percent }) => this.set({ status: 'baixando', percent: Math.round(percent) }))
    // Sem internet, a próxima verificação tenta de novo.
    const check = () => void this.check().catch(() => {})
    check()
    setInterval(check, CHECK_EVERY)
  }

  /** Procura a versão mais nova do canal escolhido. Devolve o número dela, ou null quando esta é a mais nova. */
  async check(): Promise<string | null> {
    if (this.state.status === 'baixando' || this.state.status === 'instalando') return this.state.version
    // A lista do GitHub ordena beta.9 depois de beta.13, então quem escolhe é a comparação dos números.
    const response = await net
      .fetch(`https://api.github.com/repos/${REPOSITORY}/releases?per_page=100`, { headers: { Accept: 'application/vnd.github+json' } })
      .catch(() => {
        throw new Error('Não foi possível falar com o GitHub. Confira a internet e tente de novo.')
      })
    if (response.status === 403 || response.status === 429) throw new Error('O GitHub limitou as consultas desta rede. Tente de novo em uma hora.')
    if (!response.ok) throw new Error(`O GitHub respondeu ${response.status}. Tente de novo mais tarde.`)
    const version = newestVersion((await response.json()) as Release[], app.getVersion(), this.channel())
    this.set({ status: version ? 'disponivel' : 'nenhuma', version, message: null })
    return version
  }

  /** Baixa, instala em silêncio e reabre o aplicativo. */
  async install(): Promise<void> {
    const { version, status } = this.state
    if (!version || (status !== 'disponivel' && status !== 'erro')) return
    this.set({ status: 'baixando', percent: 0, message: null })
    try {
      if (!app.isPackaged) throw new Error('só o aplicativo instalado se atualiza.')
      const { autoUpdater } = electronUpdater
      // Aponta para a versão escolhida. O latest.yml dela traz o SHA512 que o instalador precisa ter.
      autoUpdater.setFeedURL({ provider: 'generic', url: `https://github.com/${REPOSITORY}/releases/download/v${version}` })
      const found = await autoUpdater.checkForUpdates()
      if (found?.updateInfo.version !== version) throw new Error(`a versão ${version} não está completa no GitHub.`)
      await autoUpdater.downloadUpdate()
      this.set({ status: 'instalando' })
      autoUpdater.quitAndInstall(true, true)
    } catch (error) {
      this.set({ status: 'erro', message: `A atualização falhou: ${(error as Error).message.slice(0, 200)}` })
    }
  }

  private set(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch }
    this.emit(this.state)
  }
}
