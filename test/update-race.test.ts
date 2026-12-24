import { expect, it, vi } from 'vitest'
const auto = vi.hoisted(() => ({ autoDownload: true, autoInstallOnAppQuit: false, on: vi.fn(), setFeedURL: vi.fn(), checkForUpdates: vi.fn(async () => ({ updateInfo: { version: '9.9.9' } })), downloadUpdate: vi.fn(() => new Promise(() => {})), quitAndInstall: vi.fn() }))
const reply = { ok: true, status: 200, json: async () => [{ tag_name: 'v9.9.9', draft: false, assets: [{ name: 'latest.yml' }] }] }
const fetch = vi.hoisted(() => vi.fn())
vi.mock('electron', () => ({ app: { isPackaged: true, getVersion: () => '0.1.0', getPath: () => '/tmp/atualizacao-teste' }, net: { fetch } }))
vi.mock('electron-updater', () => ({ default: { autoUpdater: auto } }))
const { Updater } = await import('../src/main/updater')

it('uma busca em andamento não desfaz o download', async () => {
  const updater = new Updater(() => {}, () => 'beta')
  fetch.mockResolvedValue(reply)
  await updater.check()
  let answer = (_: unknown) => {}
  fetch.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  const searching = updater.check()
  void updater.install()
  await vi.waitFor(() => expect(auto.downloadUpdate).toHaveBeenCalledTimes(1))
  answer(reply)
  await searching
  void updater.install()
  await new Promise((r) => setTimeout(r, 50))
  expect({ status: updater.state.status, downloads: auto.downloadUpdate.mock.calls.length }).toEqual({ status: 'baixando', downloads: 1 })
})
