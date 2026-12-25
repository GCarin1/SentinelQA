import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { _electron, type ElectronApplication, type Locator, type Page } from 'playwright-core'
import { onTestFailed, vi } from 'vitest'

const shots = process.env['SHOTS_DIR']

// Com vários arquivos ao mesmo tempo, cada vaga do vitest usa a sua tela virtual (`scripts/e2e.mjs`).
const display = process.env['E2E_DISPLAYS']?.split(' ')[Number(process.env['VITEST_POOL_ID']) - 1]
if (display) process.env['DISPLAY'] = display

/** Abre o aplicativo compilado com dados próprios e um CLI do Claude falso. */
export class TestApp {
  readonly dir = mkdtempSync(join(tmpdir(), 'sentinel-e2e-'))
  readonly exports = join(this.dir, 'exportados')
  /** Pasta do usuário só do teste: as IDEs reais da máquina não são tocadas. */
  readonly home = join(this.dir, 'usuario')
  /** Cada vez que o aplicativo abriu o CLI do Claude. */
  readonly commands = join(this.dir, 'comandos.txt')
  /** Endereços que o aplicativo pediu ao sistema para abrir. */
  opened = () => this.app.evaluate(() => (globalThis as any).opened as string[])
  readonly errors: string[] = []
  app!: ElectronApplication
  ui!: Page

  constructor(cliReply: string) {
    mkdirSync(join(this.dir, 'bin'))
    mkdirSync(this.exports)
    mkdirSync(this.home)
    const cli = join(this.dir, 'bin', 'claude')
    writeFileSync(
      cli,
      `#!/usr/bin/env node
const args = process.argv.slice(2)
require('node:fs').appendFileSync(${JSON.stringify(this.commands)}, args.join(' ') + '\\n')
if (args[0] === 'auth') console.log('{"loggedIn":true}')
else if (args[0] === 'mcp') {
  const fs = require('node:fs')
  const file = ${JSON.stringify(join(this.dir, 'claude-mcp.txt'))}
  if (args[1] === 'add') fs.writeFileSync(file, args.join(' '))
  else if (!fs.existsSync(file)) process.exit(1)
  else if (args[1] === 'get') console.log(fs.readFileSync(file, 'utf8'))
  else fs.rmSync(file)
}
else if (args[0] === '--help') console.log('--tools')
else {
  const prompt = require('node:fs').readFileSync(0, 'utf8')
  require('node:fs').appendFileSync(${JSON.stringify(join(this.dir, 'pedidos.txt'))}, prompt + '\\n=====\\n')
  const reply = (prompt) => { ${cliReply} }
  console.log(JSON.stringify({ is_error: false, result: JSON.stringify(reply(prompt)), total_cost_usd: 0.01 }))
}`,
    )
    chmodSync(cli, 0o755)
  }

  async launch(): Promise<void> {
    const env = { ...process.env, PATH: join(this.dir, 'bin') + delimiter + process.env['PATH'], HOME: this.home, XDG_CONFIG_HOME: join(this.home, '.config') } as Record<string, string>
    delete env['NODE_OPTIONS']
    this.app = await _electron.launch({
      args: ['.', `--user-data-dir=${join(this.dir, 'dados')}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
      env,
    })
    this.ui = await vi.waitFor(() => {
      const page = this.app.windows().find((item) => item.url().endsWith('renderer/index.html'))
      if (!page) throw new Error('A janela não abriu.')
      return page
    }, 20_000)
    this.ui.setDefaultTimeout(8_000)
    this.ui.on('pageerror', (error) => this.errors.push(error.message))
    await this.ui.getByText('SentinelQA', { exact: true }).waitFor()
    await this.app.evaluate(({ dialog, shell, webContents }, target) => {
      for (const wc of webContents.getAllWebContents()) wc.on('will-prevent-unload', (event) => (globalThis as any).asksToClose || event.preventDefault())
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] })
      shell.showItemInFolder = () => {}
      const opened: string[] = ((globalThis as any).opened = [])
      shell.openExternal = async (url) => void opened.push(url)
    }, this.exports)
  }

  /** Abre um bloco recolhido, se ainda não estiver aberto. */
  async unfold(selector: string): Promise<void> {
    const block = this.ui.locator(selector)
    await block.waitFor()
    if (!(await block.evaluate((element) => (element as HTMLDetailsElement).open))) await block.locator('> summary').click()
  }

  /** Abre as opções de execução da página Testes. */
  async runOptions(): Promise<void> {
    if (await this.ui.locator('.run-options:popover-open').count()) return
    await this.ui.getByRole('button', { name: /^Como executar/ }).click()
    await this.ui.locator('.run-options:popover-open').waitFor()
  }

  /** Abre um item da lista de Bugs ou de Testes. */
  async openItem(item: string | number): Promise<void> {
    const rows = typeof item === 'number' ? this.ui.locator(`.bug-list button[data-row="${item}"]`) : this.ui.locator('.bug-list button[data-row]', { hasText: item })
    await rows.first().click()
  }

  /** Abre no construtor o passo com este texto e devolve onde ele se edita. */
  async openStep(text: string): Promise<Locator> {
    const step = this.ui.getByRole('list', { name: 'Passos' }).locator(':scope > li', { hasText: text }).first()
    const head = step.locator('button[aria-expanded]').first()
    if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click()
    // Enquanto o passo abre, o que está nele ainda muda de lugar, e um clique poderia cair fora.
    await this.ui.evaluate(() => Promise.all(document.getAnimations().map((item) => item.effect?.getComputedTiming().endTime === Infinity || item.finished.catch(() => {}))))
    return step
  }

  /** Acrescenta um passo depois do que está aberto no construtor. */
  async addStep(menu: 'Conferência' | 'Mais' | 'Fluxo', item: string): Promise<void> {
    await this.ui.getByRole('group', { name: /^Acrescentar/ }).getByRole('button', { name: menu, exact: true }).click()
    await this.ui.locator(':popover-open').getByRole('menuitem', { name: item, exact: true }).click()
  }

  /** Escolhe uma ação do menu Mais. */
  more(action: string): Promise<void> {
    return this.menu('Mais', action)
  }

  /** O menu que acabou de ser usado ainda está saindo da tela: só o aberto vale. */
  async menu(name: string, action: string): Promise<void> {
    await this.ui.getByRole('button', { name, exact: true }).click()
    await this.ui.locator(':popover-open').getByRole('menuitem', { name: action, exact: true }).click()
  }

  /** Numa falha, mostra o que estava na janela. Chamar em beforeEach. */
  explainFailure(): void {
    onTestFailed(async () => console.error(this.errors.join('\n'), await this.ui.locator('body').innerText()))
  }

  /** Captura só a interface, quando outras janelas a cobrem. */
  async uiShot(name: string): Promise<void> {
    if (!shots) return
    // Espera a entrada animada terminar.
    await this.ui.waitForTimeout(500)
    await this.ui.screenshot({ path: join(shots, `${name}.png`) })
  }

  /** Com SHOTS_DIR, grava a tela inteira (o site é uma camada nativa que a captura da página não inclui). */
  shot(name: string): void {
    if (shots) execFileSync('import', ['-window', 'root', join(shots, `${name}.png`)])
  }
}
