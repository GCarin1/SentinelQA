// Atualiza a base de bibliotecas com falha conhecida, que vai dentro do aplicativo. Rode antes de publicar uma versão.
// Fonte: Retire.js (Apache-2.0). Fica só o que a análise usa, para o instalador não crescer à toa.
import { readFileSync, writeFileSync } from 'node:fs'

const SOURCE = 'https://raw.githubusercontent.com/RetireJS/retire.js/master/repository/jsrepository-v5.json'
const file = process.argv[2]
const all = JSON.parse(file ? readFileSync(file, 'utf8') : await (await fetch(SOURCE)).text())

// Ler `require` ou criar um objeto na página poderia carregar algo ou mudar o site.
const reads = (expression) => !/\brequire\(|\bnew /.test(expression)
const pick = (list) => (list?.length ? list : undefined)
const libraries = Object.fromEntries(
  Object.entries(all)
    .filter(([name]) => name !== 'retire-example' && name !== 'dont check')
    .map(([name, { vulnerabilities, extractors }]) => [
      name,
      {
        func: pick(extractors.func?.filter(reads)),
        uri: pick(extractors.uri),
        filename: pick(extractors.filename),
        filecontent: pick(extractors.filecontent),
        filecontentreplace: pick(extractors.filecontentreplace),
        flaws: vulnerabilities.map(({ below, atOrAbove, excludes, severity, cwe, identifiers = {} }) => ({
          below,
          atOrAbove,
          excludes,
          severity,
          cwe: pick(cwe),
          summary: identifiers.summary?.slice(0, 200),
          id: identifiers.CVE?.[0] ?? identifiers.githubID,
        })),
      },
    ])
    .filter(([, { flaws }]) => flaws.length),
)
writeFileSync(new URL('../src/main/security/libraries.json', import.meta.url), `${JSON.stringify({ date: new Date().toISOString().slice(0, 10), source: SOURCE, license: 'Apache-2.0', libraries })}\n`)
