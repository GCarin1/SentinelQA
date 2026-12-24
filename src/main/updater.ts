import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { app, net } from 'electron'
import electronUpdater from 'electron-updater'
import { macFailure, MacUpdate } from './mac-update'
import { versionNotes, type PublishedRelease, type VersionNotes } from '../shared/notes'
import { newestVersion, updateFile, type UpdateChannel } from '../shared/version'
import type { UpdateState } from '../shared/types'

const CHECK_EVERY = 4 * 60 * 60 * 1000
const REPOSITORY = 'GCarin1/SentinelQA'
const DOWNLOADS = `https://github.com/${REPOSITORY}/releases/download`

export class Updater {
  /** No Mac, a troca é do próprio SentinelQA. */
  private mac: MacUpdate | null = null
  /** O que a última busca trouxe do GitHub. */
  private found: PublishedRelease[] | null = null
  private readonly arch = app.runningUnderARM64Translation ? 'arm64' : process.arch

  state: UpdateState = { status: 'nenhuma', version: null, percent: 0, message: null }

  constructor(
    private emit: (state: UpdateState) => void,
    private channel: () => UpdateChannel,
    /** O que se perderia ao reiniciar agora, ou null. */
    private busy: () => string | null = () => null,
  ) {}

  start(): void {
    // Fora do app instalado não existe o que atualizar.
    if (!app.isPackaged) return
    if (process.platform !== 'darwin') this.prepare()
    // Sem internet, a próxima verificação tenta de novo.
    const check = () => void this.check().catch(() => {})
    check()
    setInterval(check, CHECK_EVERY)
  }

  private prepare(): void {
    const { autoUpdater } = electronUpdater
    autoUpdater.autoDownload = false
    // Quem baixou e não reiniciou recebe a versão ao fechar o aplicativo.
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.on('download-progress', ({ percent }) => this.progress(percent))
  }

  private progress(percent: number): void {
    this.set({ status: 'baixando', percent: Math.round(percent) })
  }

  /** Procura a versão mais nova do canal escolhido. Devolve o número dela, ou null quando esta é a mais nova. */
  async check(): Promise<string | null> {
    if (['baixando', 'pronta', 'instalando'].includes(this.state.status)) return this.state.version
    const releases = await this.releases()
    // O download pode ter começado durante a consulta.
    if (['baixando', 'pronta', 'instalando'].includes(this.state.status)) return this.state.version
    // A lista do GitHub ordena beta.9 depois de beta.13, então quem escolhe é a comparação dos números.
    const version = newestVersion(releases, app.getVersion(), this.channel(), updateFile(process.platform, this.arch))
    this.set({ status: version ? 'disponivel' : 'nenhuma', version, message: version && this.swapFailed() ? 'A última troca de versão não deu certo, e a anterior foi mantida. Tente de novo ou instale pelo Terminal.' : null })
    return version
  }

  private readonly folder = join(app.getPath('userData'), 'atualizacao')

  private swapFailed(): boolean {
    return process.platform === 'darwin' && existsSync(macFailure(this.folder))
  }

  /** As notas das versões deste canal. Usa a lista da última busca, que é a mesma do botão de atualizar. */
  async notes(): Promise<VersionNotes[]> {
    return versionNotes(this.found ?? (await this.releases()), app.getVersion(), this.channel(), updateFile(process.platform, this.arch))
  }

  private async releases(): Promise<PublishedRelease[]> {
    const response = await net
      .fetch(`https://api.github.com/repos/${REPOSITORY}/releases?per_page=100`, { headers: { Accept: 'application/vnd.github+json' } })
      .catch(() => {
        throw new Error('Não foi possível falar com o GitHub. Confira a internet e tente de novo.')
      })
    if (response.status === 403 || response.status === 429) throw new Error('O GitHub limitou as consultas desta rede. Tente de novo em uma hora.')
    if (!response.ok) throw new Error(`O GitHub respondeu ${response.status}. Tente de novo mais tarde.`)
    return (this.found = (await response.json()) as PublishedRelease[])
  }

  /** Baixa a versão. Com ela pronta, instala em silêncio e reabre. O reinício só acontece quando a pessoa pede. */
  async install(): Promise<void> {
    const { version, status } = this.state
    if (status === 'pronta') return this.restart()
    if (!version || (status !== 'disponivel' && status !== 'erro')) return
    this.set({ status: 'baixando', percent: 0, message: null })
    try {
      if (!app.isPackaged) throw new Error('só o aplicativo instalado se atualiza.')
      await (process.platform === 'darwin' ? this.downloadMac(version) : this.download(version))
      this.set({ status: 'pronta', percent: 100 })
    } catch (error) {
      this.set({ status: 'erro', message: `A atualização falhou: ${(error as Error).message.slice(0, 200)}` })
    }
  }

  private async download(version: string): Promise<void> {
    const { autoUpdater } = electronUpdater
    // Aponta para a versão escolhida. O latest.yml dela traz o SHA512 que o instalador precisa ter.
    autoUpdater.setFeedURL({ provider: 'generic', url: `${DOWNLOADS}/v${version}` })
    const found = await autoUpdater.checkForUpdates()
    if (found?.updateInfo.version !== version) throw new Error(`a versão ${version} não está completa no GitHub.`)
    await autoUpdater.downloadUpdate()
  }

  private async downloadMac(version: string): Promise<void> {
    const mac = new MacUpdate({
      exe: app.getPath('exe'),
      folder: this.folder,
      arch: this.arch,
      base: DOWNLOADS,
      request: (url) => net.fetch(url),
    })
    await mac.download(version, (percent) => this.progress(percent))
    // Fechar o aplicativo também aplica a versão. Só o botão o abre de novo.
    if (!this.mac) app.once('will-quit', () => this.mac?.apply(this.state.status === 'instalando'))
    this.mac = mac
  }

  private restart(): void {
    const work = this.busy()
    if (work) throw new Error(`${work} Espere terminar ou interrompa antes de reiniciar.`)
    this.set({ status: 'instalando' })
    if (this.mac) app.quit()
    else electronUpdater.autoUpdater.quitAndInstall(true, true)
  }

  private set(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch }
    this.emit(this.state)
  }
}
