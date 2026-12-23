import { beforeEach, expect, it, vi } from 'vitest'

const auto = vi.hoisted(() => ({
  autoDownload: true, autoInstallOnAppQuit: false, on: vi.fn(), setFeedURL: vi.fn(),
  checkForUpdates: vi.fn(async () => ({ updateInfo: { version: '9.9.9' } })), downloadUpdate: vi.fn(async () => []), quitAndInstall: vi.fn(),
}))
const fetch = vi.hoisted(() => vi.fn(async () => ({ ok: true, status: 200, json: async () => [{ tag_name: 'v9.9.9', draft: false, assets: [{ name: 'latest.yml' }] }] })))
vi.mock('electron', () => ({ app: { isPackaged: true, getVersion: () => '0.1.0', getPath: () => '/tmp/sentinelqa-teste' }, net: { fetch } }))
vi.mock('electron-updater', () => ({ default: { autoUpdater: auto } }))
const { Updater } = await import('../src/main/updater')

beforeEach(() => vi.clearAllMocks())

it('baixa sem reiniciar, e só o segundo clique instala', async () => {
  const seen: string[] = []
  let work: string | null = 'Há um agente em execução.'
  const updater = new Updater(({ status }) => void seen.push(status), () => 'beta', () => work)
  expect(await updater.check()).toBe('9.9.9')
  await updater.install()
  expect(seen).toEqual(['disponivel', 'baixando', 'pronta'])
  expect(auto.quitAndInstall).not.toHaveBeenCalled()
  // Uma nova busca não descarta o que já foi baixado.
  await updater.check()
  expect(updater.state.status).toBe('pronta')
  await expect(updater.install()).rejects.toThrow('Espere terminar ou interrompa')
  expect(auto.quitAndInstall).not.toHaveBeenCalled()
  work = null
  await updater.install()
  expect(auto.quitAndInstall).toHaveBeenCalledOnce()
  expect(updater.state.status).toBe('instalando')
})

it('um download que falha pode ser tentado de novo', async () => {
  const updater = new Updater(() => {}, () => 'beta')
  await updater.check()
  auto.downloadUpdate.mockRejectedValueOnce(new Error('rede caiu'))
  await updater.install()
  expect(updater.state).toMatchObject({ status: 'erro', message: expect.stringContaining('rede caiu') })
  await updater.install()
  expect(updater.state.status).toBe('pronta')
})
