import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { IDE_AGENT, type IdeModel } from '../../shared/ide-model'

const MARK = '<!-- Criado pelo SentinelQA. Ele é regravado quando você muda o modelo no aplicativo. -->'
const quote = (value: string) => JSON.stringify(value)

/** Onde cada IDE procura os agentes da pessoa, que valem para todos os projetos. */
function fileOf(client: string): string | null {
  if (client === 'cursor') return join(homedir(), '.cursor', 'agents', `${IDE_AGENT}.md`)
  if (client === 'vscode') return join(process.env['COPILOT_HOME'] ?? join(homedir(), '.copilot'), 'agents', `${IDE_AGENT}.agent.md`)
  if (client === 'claude') return join(homedir(), '.claude', 'agents', `${IDE_AGENT}.md`)
  return null
}

function header(client: string, { model, effort, context }: IdeModel): string[] {
  if (client === 'cursor') {
    const options = [effort && `effort=${effort}`, context && `context=${context}`].filter(Boolean).join(',')
    return [`model: ${quote(options ? `${model}[${options}]` : model)}`]
  }
  // Só as ferramentas da escuta: este agente não precisa de arquivos nem de comandos.
  if (client === 'claude') return [`model: ${quote(model)}`, ...(effort ? [`effort: ${effort}`] : []), 'tools: mcp__sentinelqa__esperar_pedido, mcp__sentinelqa__responder_pedido']
  return [`model: ${quote(model)}`, ...(effort ? [`reasoning-effort: ${effort}`] : []), "tools: ['sentinelqa/*']"]
}

/** Grava o agente que usa o modelo escolhido, ou o apaga quando volta a valer o modelo do chat. */
export function writeIdeAgent(client: string, choice: IdeModel): void {
  const file = fileOf(client)
  if (!file) {
    if (choice.model) throw new Error('O SentinelQA só escolhe o modelo no Cursor, no VS Code e no Claude Code. Nesta IDE, escolha no chat.')
    return
  }
  const exists = existsSync(file)
  if (exists && !readFileSync(file, 'utf8').includes(MARK)) {
    if (!choice.model) return
    throw new Error(`${file} já existe e não foi criado pelo SentinelQA. Renomeie esse agente para escolher o modelo por aqui.`)
  }
  if (!choice.model) {
    if (exists) rmSync(file)
    return
  }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(
    file,
    `---
name: ${IDE_AGENT}
description: Atende os pedidos do SentinelQA. Use só quando a pessoa pedir por ele.
${header(client, choice).join('\n')}
---
${MARK}

Chame a ferramenta esperar_pedido do SentinelQA, responda cada pedido com responder_pedido e continue até a ferramenta avisar que a escuta terminou.
Responda só com o que o pedido exige. Não leia nem altere arquivos e não execute comandos.
`,
  )
}
