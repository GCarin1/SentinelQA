// Planeja e documenta uma versão a partir dos commits (Conventional Commits).
//   node scripts/release.mjs plan  <stable|beta>   decide a versão; vazia quando não há o que publicar
//   node scripts/release.mjs notes <versão>        grava SHA256SUMS.txt e release-notes.md a partir de dist/
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const REPO = 'https://github.com/GCarin1/SentinelQA'
const SECTIONS = [
  ['feat', 'Novidades'],
  ['fix', 'Correções'],
  ['perf', 'Desempenho'],
  ['refactor', 'Mudanças internas'],
  ['build', 'Build e publicação'],
  ['docs', 'Documentação'],
]
const RELEASABLE = new Set(['feat', 'fix', 'perf'])

export function parseCommit({ sha, message }) {
  const [subject = '', ...rest] = message.trim().split('\n')
  const match = /^(\w+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/.exec(subject)
  if (!match) return null
  const body = rest
    .filter((line) => !/^(Co-Authored-By|Claude-Session|Signed-off-by|Sem-Nota):/i.test(line))
    .join('\n')
    .trim()
  const breaking = Boolean(match[3]) || /^BREAKING CHANGE:/m.test(body)
  // Um commit posterior pode tirar das notas o que ficou fora da versão.
  const hides = [...message.matchAll(/^Sem-Nota: *([0-9a-f]{7,40})/gim)].map((found) => found[1])
  return { sha, hides, type: match[1].toLowerCase(), scope: match[2] ?? '', text: match[4], body, breaking }
}

/** Próxima versão, ou null quando nenhum commit muda o aplicativo para o usuário. */
export function nextVersion(tags, sinceStable, sinceLast, channel) {
  const relevant = (commits) => commits.some((commit) => commit.breaking || RELEASABLE.has(commit.type))
  if (!relevant(sinceStable) || !relevant(sinceLast)) return null
  const [major, minor, patch] = lastStable(tags).slice(1).split('.').map(Number)
  const breaking = sinceStable.some((commit) => commit.breaking)
  let base
  // Antes da 1.0, uma quebra de compatibilidade sobe a versão menor.
  if (breaking && major > 0) base = `${major + 1}.0.0`
  else if (breaking || sinceStable.some((commit) => commit.type === 'feat')) base = `${major}.${minor + 1}.0`
  else base = `${major}.${minor}.${patch + 1}`
  if (channel === 'stable') return base
  const betas = tags.map((tag) => new RegExp(`^v${base}-beta\\.(\\d+)$`).exec(tag)).filter(Boolean)
  return `${base}-beta.${Math.max(0, ...betas.map((match) => Number(match[1]))) + 1}`
}

export function lastStable(tags) {
  const stable = tags.filter((tag) => /^v\d+\.\d+\.\d+$/.test(tag))
  const key = (tag) => tag.slice(1).split('.').reduce((sum, part) => sum * 1e5 + Number(part), 0)
  return stable.sort((a, b) => key(b) - key(a))[0] ?? 'v0.0.0'
}

export function renderNotes({ version, commits, previous, files, date }) {
  const beta = version.includes('-')
  const installer = files.find((file) => file.name.endsWith('.exe'))
  const raw = `https://raw.githubusercontent.com/GCarin1/SentinelQA/v${version}/scripts`
  const out = [
    beta
      ? '> Versão de teste publicada pela branch `develop`. Pode mudar ou falhar; a versão estável sai pela `main`.'
      : 'Versão estável, publicada pela branch `main`.',
    '',
    `Publicada em ${date}, para Windows 10 ou mais recente (64 bits) e macOS 13 ou mais recente (Apple Silicon e Intel).`,
  ]
  const item = ({ scope, text, body, sha }) => {
    const title = `- ${scope ? `**${scope}:** ` : ''}${text} ([${sha.slice(0, 7)}](${REPO}/commit/${sha}))`
    return body ? `${title}\n\n${body.replace(/^/gm, '  ')}\n` : title
  }
  const hidden = commits.flatMap(({ hides }) => hides)
  commits = commits.filter(({ sha }) => !hidden.some((start) => sha.startsWith(start)))
  const breaking = commits.filter((commit) => commit.breaking)
  if (breaking.length) out.push('', '## Exige atenção ao atualizar', '', ...breaking.map(item))
  for (const [type, title] of SECTIONS) {
    const items = commits.filter((commit) => commit.type === type && !commit.breaking)
    if (items.length) out.push('', `## ${title}`, '', ...items.map(item))
  }
  out.push(
    '',
    '## Como instalar',
    '',
    'Quem já usa o SentinelQA vê esta versão no alto da janela, com o botão **Atualizar**. As versões 0.1.0-beta.9 a 0.1.0-beta.13 têm uma falha na busca por atualizações: nelas, instale esta versão uma vez por aqui.',
    '',
    '### Windows',
    '',
    '**Pelo terminal (PowerShell):** baixa, confere o SHA256 e instala.',
    '',
    '```powershell',
    ...(beta ? ["$env:SENTINELQA_CHANNEL = 'beta'"] : []),
    `irm ${raw}/install.ps1 | iex`,
    '```',
    '',
    `**Pelo instalador:** baixe \`${installer.name}\` abaixo e execute. O instalador ainda não tem assinatura digital, então o Windows pode exibir um aviso.`,
    '',
    '### Mac',
    '',
    '**Pelo Terminal (recomendado):** baixa, confere o SHA256, instala e abre, sem aviso do macOS.',
    '',
    '```bash',
    `curl -fsSL ${raw}/install.sh | ${beta ? 'SENTINELQA_CHANNEL=beta ' : ''}bash`,
    '```',
    '',
    `**Pelo instalador:** baixe \`SentinelQA-${version}-mac-arm64.dmg\` (Apple Silicon, M1 em diante) ou \`SentinelQA-${version}-mac-x64.dmg\` (Intel), abra e arraste o SentinelQA para Aplicativos. Ele ainda não tem a certificação da Apple, então o macOS bloqueia a primeira abertura: vá em **Ajustes do Sistema > Privacidade e Segurança** e escolha **Abrir Mesmo Assim**.`,
    '',
    'O instalador para Apple Silicon é gerado em um Mac com Intel. Antes de publicar, a assinatura, o processador e a versão dele são conferidos, mas ele não é aberto em um Mac com esse processador.',
    '',
    '## Conferir o download',
    '',
    'No Windows:',
    '',
    '```powershell',
    `(Get-FileHash .\\${installer.name} -Algorithm SHA256).Hash`,
    '```',
    '',
    'No Mac:',
    '',
    '```bash',
    `shasum -a 256 SentinelQA-${version}-mac-arm64.dmg`,
    '```',
    '',
    '| Arquivo | Tamanho | SHA256 |',
    '|---|---|---|',
    ...files.map(({ name, size, sha256 }) => `| \`${name}\` | ${(size / 1048576).toFixed(1)} MB | \`${sha256}\` |`),
  )
  if (previous) out.push('', `Mudanças completas: [${previous}...v${version}](${REPO}/compare/${previous}...v${version})`)
  return out.join('\n') + '\n'
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

function commitsSince(tag) {
  const range = tag ? `${tag}..HEAD` : 'HEAD'
  return git('log', range, '--no-merges', '--format=%H%x1f%B%x1e')
    .split('\x1e')
    .map((entry) => entry.trim().split('\x1f'))
    .filter(([sha]) => sha)
    .map(([sha, message]) => parseCommit({ sha, message }))
    .filter(Boolean)
}

function previousTag(channel) {
  const tags = git('tag', '--list', 'v*').split('\n').filter(Boolean)
  const stable = lastStable(tags)
  const stableOrNone = tags.includes(stable) ? stable : null
  if (channel === 'stable') return { tags, stable: stableOrNone, last: stableOrNone }
  // Betas já incluídas neste histórico; a mais nova delas marca onde as notas começam.
  const merged = git('tag', '--list', 'v*-beta.*', '--merged', 'HEAD', '--sort=-creatordate').split('\n').filter(Boolean)
  const newer = merged.find((tag) => !stableOrNone || Number(git('rev-list', '--count', `${stableOrNone}..${tag}`)) > 0)
  return { tags, stable: stableOrNone, last: newer ?? stableOrNone }
}

function main([command, value]) {
  if (command === 'plan') {
    if (value !== 'stable' && value !== 'beta') throw new Error('Informe o canal: stable ou beta.')
    const { tags, stable, last } = previousTag(value)
    const version = nextVersion(tags, commitsSince(stable), commitsSince(last), value) ?? ''
    console.log(version || 'Nenhuma mudança para publicar.')
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`)
  } else if (command === 'notes') {
    const files = readdirSync('dist')
      .filter((name) => /^(SentinelQA-Setup-.+\.exe(\.blockmap)?|SentinelQA-.+-mac-(arm64|x64)\.(dmg|zip)|latest\.yml)$/.test(name))
      .map((name) => {
        const path = join('dist', name)
        return { name, size: statSync(path).size, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') }
      })
    const expected = [`SentinelQA-Setup-${value}.exe`, ...['arm64', 'x64'].flatMap((arch) => ['dmg', 'zip'].map((type) => `SentinelQA-${value}-mac-${arch}.${type}`))]
    const missing = expected.filter((name) => !files.some((file) => file.name === name))
    if (missing.length) throw new Error(`Falta em dist/: ${missing.join(', ')}.`)
    writeFileSync('dist/SHA256SUMS.txt', files.map(({ sha256, name }) => `${sha256}  ${name}\n`).join(''))
    const { last } = previousTag(value.includes('-') ? 'beta' : 'stable')
    const installers = files.filter(({ name }) => /\.(exe|dmg|zip)$/.test(name))
    const date = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
    writeFileSync('release-notes.md', renderNotes({ version: value, commits: commitsSince(last), previous: last, files: installers, date }))
  } else {
    throw new Error('Use: release.mjs plan <canal> | notes <versão>')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2))
