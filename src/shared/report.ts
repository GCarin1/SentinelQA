import { CAUSE_LABEL } from './failure'
import { placeOf } from './browsers'
import { NETWORK_LABEL } from './condition'
import { attemptsText, seconds } from './history'
import { MASK, maskText } from './mask'
import { isOwnField } from './mask-fields'
import { withoutSecrets } from './data'
import { withoutDocuments } from './documents'
import { gherkinLines, midSentence, type Keywords, type TestCase } from './steps'

const escape = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

/** Página única, sem script nem recurso externo, com o resultado mais recente de cada teste. `image` dá a captura da falha, um JPEG em base64. */
export function testReport(tests: TestCase[], mask: boolean, image: (id: number) => string | null = () => null, now = new Date(), language: Keywords = 'pt', data: string[] = []): string {
  // Senhas nunca entram, nem com o mascaramento desligado. `data` são os nomes de dados, que podem aparecer.
  const visible = (test: TestCase) => {
    const safe = withoutSecrets(test, data)
    return mask ? withoutDocuments(safe).test : safe
  }
  const text = (value: string) => escape(mask ? maskText(value) : value)
  const when = (date: string | Date) => new Date(date).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  const passed = tests.filter(({ lastRun }) => lastRun?.ok).length
  const failed = tests.filter(({ lastRun }) => lastRun && !lastRun.ok).length
  const features = [...new Set(tests.map(({ feature }) => feature))].sort((a, b) => a.localeCompare(b, 'pt-BR'))

  const table = (test: TestCase): string => {
    const { examples } = visible(test)
    if (!examples) return ''
    const failed = test.lastRun?.failedExamples ?? []
    const own = examples.columns.map((column) => mask && isOwnField(column))
    const cells = (tag: string, row: string[]) => row.map((cell, index) => `<${tag}>${tag === 'td' && own[index] && cell ? MASK : text(cell)}</${tag}>`).join('')
    const rows = examples.rows.map((row, index) => `<tr${failed.includes(index) ? ' class="broken"' : ''}><td>${index + 1}</td>${cells('td', row)}</tr>`)
    return `<table><tr><th>Exemplo</th>${cells('th', examples.columns)}</tr>${rows.join('')}</table>`
  }
  const scenario = (test: TestCase): string => {
    const { id, name, steps, viewport, lastRun } = visible(test)
    const state = !lastRun ? 'Não executado' : lastRun.ok ? 'Passou' : 'Falhou'
    const details = [
      lastRun && `${when(lastRun.startedAt)}, ${placeOf(lastRun)}${lastRun.environment ? `, ${lastRun.environment}` : ''}${lastRun.network ? `, Rede: ${NETWORK_LABEL[lastRun.network]}` : ''}, ${seconds(lastRun.durationMs)}`,
      viewport && `${viewport.width} x ${viewport.height}`,
      `teste ${id}`,
    ].filter(Boolean)
    const lines = gherkinLines(steps, language).map((line, index) => {
      const broken = lastRun && !lastRun.ok && lastRun.failedStep === index
      return `<li${broken ? ' class="broken"' : ''}>${text(line)}${broken ? `<p>${text(lastRun.message ?? 'Falhou.')}${lastRun.cause ? ` Causa: ${CAUSE_LABEL[lastRun.cause].toLowerCase()}.` : ''}</p>` : ''}</li>`
    })
    const shot = lastRun && !lastRun.ok ? image(id) : null
    const first = lastRun?.firstFailure
    const tried = lastRun && attemptsText(lastRun)
    const again = tried ? `<p>${text(`${tried}.${first ? ` Na 1ª, parou no passo ${first.failedStep + 1}: ${midSentence(first.message)}` : ''}`)}</p>` : ''
    return `<details class="${!lastRun ? 'none' : lastRun.ok ? 'ok' : 'bad'}"${lastRun && !lastRun.ok ? ' open' : ''}>
<summary><b>${state}</b> ${text(name)}<small>${text(details.join(', '))}</small></summary>
${again}<ol>${lines.join('')}</ol>${table(test)}${shot ? `\n<img alt="Tela no momento da falha" src="data:image/jpeg;base64,${shot}">` : ''}
</details>`
  }

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Relatório de testes</title>
<style>
body { max-width: 900px; margin: 32px auto; padding: 0 20px; font: 15px/1.5 "Segoe UI", system-ui, sans-serif; color: #232427; background: #fff; }
h1 { margin: 0; font-size: 24px; } h2 { margin: 28px 0 8px; font-size: 17px; }
small { display: block; color: #5c6066; font-size: 13px; }
dl { display: flex; gap: 32px; margin: 20px 0; } dt { color: #5c6066; } dd { margin: 0; font-size: 24px; font-weight: 600; }
details { margin: 8px 0; border: 1px solid #d6d8dc; border-left-width: 4px; border-radius: 6px; padding: 8px 14px; break-inside: avoid; }
.ok { border-left-color: #3b6ea5; } .bad { border-left-color: #b0483d; } .none { border-left-color: #a5a8ad; }
summary { cursor: pointer; } summary b { display: inline-block; min-width: 110px; } .bad b, .broken { color: #96352b; }
ol { list-style: none; margin: 10px 0 4px; padding: 0; font: 13px/1.7 Consolas, ui-monospace, Menlo, monospace; overflow-wrap: anywhere; }
table { margin: 8px 0; border-collapse: collapse; font-size: 13px; } th, td { padding: 3px 10px; border: 1px solid #d6d8dc; text-align: left; overflow-wrap: anywhere; }
img { display: block; max-width: 100%; max-height: 520px; margin: 8px 0; border: 1px solid #d6d8dc; }
p { margin: 0 0 4px; font-family: "Segoe UI", system-ui, sans-serif; }
</style>
</head>
<body>
<h1>Relatório de testes</h1>
<small>Gerado pelo SentinelQA em ${when(now)}. Mostra a execução mais recente de cada teste.</small>
<dl>
<div><dt>Passaram</dt><dd>${passed}</dd></div>
<div><dt>Falharam</dt><dd>${failed}</dd></div>
<div><dt>Não executados</dt><dd>${tests.length - passed - failed}</dd></div>
</dl>
${features.map((feature) => `<h2>${text(feature)}</h2>\n${tests.filter((test) => test.feature === feature).map(scenario).join('\n')}`).join('\n')}
</body>
</html>
`
}
