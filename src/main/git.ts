import { execFile, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { delimiter, join } from 'node:path'

/** Um comando do Git que não terminou bem. A mensagem já pode ir para a tela. */
export class GitError extends Error {
  constructor(
    message: string,
    readonly kind: 'rede' | 'recusado' | 'novidades' | 'sobrepoe' | 'cancelado' | 'outro',
    /** O que o Git escreveu, sem credenciais. */
    readonly detail: string,
  ) {
    super(message)
  }
}

/** Um endereço pode trazer usuário e senha. Nada disso sai daqui. */
export const withoutCredentials = (text: string): string => text.replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, '$1')

const OLDEST = [2, 38] as const

function places(): string[] {
  const own = process.env['SENTINELQA_GIT']
  // Vazio no teste quer dizer um computador sem Git.
  if (own !== undefined) return own ? [own] : []
  const name = process.platform === 'win32' ? 'git.exe' : 'git'
  if (process.platform === 'darwin') {
    // O /usr/bin/git existe sem o Git instalado, e só tocar nele abre a janela de instalação da Apple.
    const dirs = [...(process.env['PATH'] ?? '').split(delimiter).filter((dir) => dir && dir !== '/usr/bin'), '/opt/homebrew/bin', '/usr/local/bin']
    return [...dirs, '/Library/Developer/CommandLineTools/usr/bin', '/Applications/Xcode.app/Contents/Developer/usr/bin'].map((dir) => join(dir, name))
  }
  const known =
    process.platform === 'win32'
      ? [
          join(process.env['ProgramFiles'] ?? 'C:\\Program Files', 'Git', 'cmd'),
          join(process.env['LOCALAPPDATA'] ?? '', 'Programs', 'Git', 'cmd'),
        ]
      : []
  return [...(process.env['PATH'] ?? '').split(delimiter), ...known].filter(Boolean).map((dir) => join(dir, name))
}
/** Procura a cada vez: o Git pode ser instalado com o aplicativo aberto. */
export const findGit = (): string | null => places().find((path) => existsSync(path)) ?? null

function explain(detail: string): GitError {
  const text = detail.toLowerCase()
  const has = (...parts: string[]) => parts.some((part) => text.includes(part))
  if (has('unable to create', 'cannot lock ref') && has('file name too long'))
    return new GitError('O nome da branch é longo demais. Use um nome mais curto.', 'outro', detail)
  if (has('non-fast-forward', 'fetch first', 'stale info', 'cannot lock ref'))
    return new GitError('Há novidades no repositório que você ainda não tem. Receba antes de enviar.', 'novidades', detail)
  if (
    has(
      'could not resolve host',
      'failed to connect',
      'connection timed out',
      'connection refused',
      'network is unreachable',
      'connection reset',
      'operation timed out',
      'could not resolve proxy',
    )
  )
    return new GitError('O repositório está fora de alcance. Confira a internet e tente de novo.', 'rede', detail)
  if (has('would be overwritten'))
    return new GitError('Você tem mudanças a salvar nos mesmos arquivos. Salve uma versão antes de continuar.', 'sobrepoe', detail)
  if (has('protected branch', 'pre-receive hook declined', 'remote rejected'))
    return new GitError('O repositório não aceita envio direto para esta branch. Crie outra branch e peça revisão.', 'recusado', detail)
  if (
    has(
      'authentication failed',
      'could not read username',
      'could not read password',
      'permission denied',
      'permission to',
      'the requested url returned error: 403',
      'the requested url returned error: 401',
      'terminal prompts disabled',
      'access denied',
      'user cancelled',
    )
  )
    return new GitError('O repositório não aceitou o acesso. Confira se a sua conta tem permissão nele.', 'recusado', detail)
  if (has('repository not found', 'does not appear to be a git repository', 'returned error: 404', 'does not exist'))
    return new GitError('O repositório não foi encontrado, ou a sua conta não tem acesso a ele.', 'recusado', detail)
  if (has('dubious ownership'))
    return new GitError('O Git não confia nesta pasta porque ela é de outro usuário do computador.', 'outro', detail)
  const line = detail.split('\n').find((part) => /^(fatal|error):/.test(part)) ?? detail.trim().split('\n')[0] ?? ''
  return new GitError(`O Git não concluiu: ${line.replace(/^(fatal|error): /, '') || 'sem detalhe'}`, 'outro', detail)
}

/** Configurações que mandam o Git executar um programa. Só servem quando vêm da pessoa, e não do repositório. */
const RUNS =
  /^(?:core\.(?:sshcommand|askpass|gitproxy|alternaterefscommand)|filter\..*\.(?:clean|smudge|process)|merge\..*\.driver|remote\..*\.(?:uploadpack|receivepack|vcs)|credential\.(?:.*\.)?helper|gpg\.(?:.*\.)?program|diff\.external|diff\..*\.(?:command|textconv))$/
const LFS = /^git-lfs (?:clean|smudge|filter-process)\b/

export interface RunOptions {
  input?: string | Buffer
  /** Pode abrir a janela de login do Git Credential Manager. */
  login?: boolean
  /** Conversa com o repositório remoto: pode ser interrompido sem deixar nada pela metade. */
  network?: boolean
  /** Códigos de saída que são uma resposta, e não uma falha. */
  accept?: number[]
  timeout?: number
}

/** Comanda o Git instalado, sem shell. A autenticação é dele: o aplicativo não vê senha nem token. */
export class Git {
  private running = new Set<ChildProcess>()
  private cancelled = false

  /** Comando de SSH que a pessoa escolheu, ou null no padrão do Git. */
  private ssh: Promise<string | null> | null = null

  constructor(
    readonly path: string,
    readonly dir: string,
  ) {}

  /** Uma configuração deste repositório que executaria um programa aqui, ou null. */
  async runsPrograms(): Promise<string | null> {
    const list = await this.list(['config', '--show-scope', '--includes', '-z', '--list'])
    for (let at = 0; at + 1 < list.length; at += 2) {
      const [scope, entry] = [list[at]!, list[at + 1]!]
      const [key = '', ...value] = entry.split('\n')
      if ((scope === 'local' || scope === 'worktree') && RUNS.test(key) && !LFS.test(value.join('\n'))) return key
    }
    return null
  }

  /** O SSH sem perguntas, com o programa que a pessoa usa. O plink não tem essa opção. */
  private async silentSsh(): Promise<Record<string, string>> {
    this.ssh ??= this.ask(['config', 'core.sshCommand'])
    const own = process.env['GIT_SSH_COMMAND'] || (await this.ssh) || 'ssh'
    return /plink/i.test(own) || process.env['GIT_SSH'] ? {} : { GIT_SSH_COMMAND: `${own} -o BatchMode=yes` }
  }

  async buffer(args: string[], { input, login = false, network = false, accept = [0], timeout = 60_000 }: RunOptions = {}): Promise<Buffer> {
    const quiet = network && !login ? await this.silentSsh() : {}
    return new Promise((resolve, reject) => {
      const child = execFile(
        this.path,
        // O repositório pode vir de outra pessoa: os hooks dele não rodam. O resto é recusado por `runsPrograms`.
        [
          '-c',
          'core.hooksPath=/dev/null',
          '-c',
          'core.fsmonitor=false',
          '-c',
          'core.quotePath=false',
          '-c',
          'protocol.ext.allow=never',
          '-c',
          'advice.detachedHead=false',
          ...(login ? [] : ['-c', 'credential.interactive=false', '-c', 'core.askPass=']),
          ...args,
        ],
        {
          cwd: this.dir,
          encoding: 'buffer',
          timeout,
          maxBuffer: 256 * 1024 * 1024,
          windowsHide: true,
          env: {
            ...Object.fromEntries(
              Object.entries(process.env).filter(
                ([name]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|COMMON_DIR|NAMESPACE)$/.test(name),
              ),
            ),
            LC_ALL: 'C.UTF-8',
            LANGUAGE: 'C',
            GIT_TERMINAL_PROMPT: '0',
            GIT_LITERAL_PATHSPECS: '1',
            GIT_EDITOR: 'true',
            GIT_MERGE_AUTOEDIT: 'no',
            GIT_OPTIONAL_LOCKS: '0',
            ...(login
              ? {}
              : {
                  GCM_INTERACTIVE: '0',
                  GIT_ASKPASS: '',
                  SSH_ASKPASS: '',
                  SSH_ASKPASS_REQUIRE: 'never',
                  ...quiet,
                }),
          },
        },
        (error, stdout, stderr) => {
          this.running.delete(child)
          const code = child.exitCode ?? -1
          if (!error || accept.includes(code)) return resolve(stdout)
          if (network && this.cancelled) return reject(new GitError('Cancelado.', 'cancelado', ''))
          if (error.killed) return reject(new GitError('O repositório demorou demais para responder.', 'rede', ''))
          reject(explain(withoutCredentials(`${stderr.toString('utf8')}\n${stdout.toString('utf8').slice(0, 2000)}`)))
        },
      )
      if (network) this.running.add(child)
      child.stdin?.on('error', () => {})
      child.stdin?.end(input)
    })
  }

  async run(args: string[], options?: RunOptions): Promise<string> {
    return (await this.buffer(args, options)).toString('utf8').replace(/\n$/, '')
  }

  /** O texto, ou null quando o Git responde que não existe. */
  async ask(args: string[]): Promise<string | null> {
    try {
      return await this.run(args)
    } catch {
      return null
    }
  }

  async list(args: string[], options?: RunOptions): Promise<string[]> {
    return (await this.buffer(args, options)).toString('utf8').split('\0').filter(Boolean)
  }

  /** Só interrompe a rede: um comando que mexe na pasta termina. */
  cancel(): void {
    this.cancelled = true
    for (const child of this.running) child.kill()
  }
  allow(): void {
    this.cancelled = false
  }

  /** Null quando a versão serve, ou o motivo. */
  async outdated(): Promise<string | null> {
    const text = await this.run(['--version'])
    const [major = 0, minor = 0] = /(\d+)\.(\d+)/.exec(text)?.slice(1).map(Number) ?? []
    return major > OLDEST[0] || (major === OLDEST[0] && minor >= OLDEST[1])
      ? null
      : `O Git instalado é o ${major}.${minor}. O SentinelQA precisa do ${OLDEST.join('.')} ou mais novo.`
  }

  /** Conteúdo de vários arquivos de uma versão, de uma vez. Um arquivo binário ou grande fica de fora. */
  async files(revision: string, dirs: string[]): Promise<Map<string, string>> {
    const entries = (await this.list(['ls-tree', '-r', '-z', '--long', '--full-tree', revision, '--', ...dirs])).flatMap((line) => {
      const [meta, file] = [line.slice(0, line.indexOf('\t')), line.slice(line.indexOf('\t') + 1)]
      const [mode, type, id, size] = meta.split(/\s+/)
      return type === 'blob' && mode !== '120000' && Number(size) <= 5 * 1024 * 1024 ? [{ file, id: id! }] : []
    })
    const contents = await this.blobs(entries.map(({ id }) => id))
    return new Map(entries.flatMap(({ file }, at) => (contents[at] == null ? [] : [[file, contents[at]!.toString('utf8')] as const])))
  }

  /** Um conteúdo por nome, como `HEAD:arquivo`. Null no que não existe. */
  async blobs(names: string[]): Promise<(Buffer | null)[]> {
    if (!names.length) return []
    const out = await this.buffer(['cat-file', '--batch'], { input: names.map((name) => `${name}\n`).join('') })
    const found: (Buffer | null)[] = []
    let at = 0
    while (found.length < names.length) {
      const end = out.indexOf(10, at)
      const header = out.subarray(at, end).toString('utf8')
      at = end + 1
      const [, type, size] = /^[0-9a-f]{40,64} (\w+) (\d+)$/.exec(header) ?? []
      if (size === undefined) {
        found.push(null)
        continue
      }
      found.push(type === 'blob' ? out.subarray(at, at + Number(size)) : null)
      at += Number(size) + 1
    }
    return found
  }
}

/** Instala o Git pelo gerenciador do Windows, que confere a assinatura do pacote, ou pela janela da Apple, que segue por conta própria. */
export async function installGit(): Promise<void> {
  if (process.platform === 'darwin') {
    await new Promise<void>((resolve) => execFile('/usr/bin/xcode-select', ['--install'], () => resolve()))
    throw new Error('Conclua a instalação na janela da Apple e escolha Já instalei.')
  }
  if (process.platform !== 'win32') throw new Error('Instale o Git pelo gerenciador de pacotes do sistema e escolha Já instalei.')
  const args = ['install', '--id', 'Git.Git', '-e', '--source', 'winget', '--accept-source-agreements', '--accept-package-agreements']
  const failed = await new Promise<string | null>((resolve) =>
    execFile('winget', args, { timeout: 15 * 60_000, windowsHide: true }, (error) =>
      resolve(
        !error
          ? null
          : (error as NodeJS.ErrnoException).code === 'ENOENT'
            ? 'O instalador do Windows não está disponível'
            : 'A instalação não terminou',
      ),
    ),
  )
  if (failed && !findGit()) throw new Error(`${failed}. Baixe o Git em git-scm.com e escolha Já instalei.`)
}
