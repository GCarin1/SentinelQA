# Findings — 0050-orcamento-de-contexto

- **Reviewer:** subagente revisor, com um modelo diferente do que implementou, somente leitura

## Findings

- error-path: o texto de bug com resposta fora do formato perdia o consumo já gasto. Corrigido: o consumo segue junto do erro — Repro: `npx vitest run test/api-connectors.test.ts -t "leva junto o consumo"`
- error-path: resposta cortada, recusada ou vazia perdia o consumo, também no Claude Code. Corrigido — Repro: `npx vitest run test/api-connectors.test.ts test/connectors.test.ts`
- edge-case: conexão que não fala de cache baixava a porcentagem das outras. Corrigido: a porcentagem só conta quem informou — Repro: `npx vitest run test/metrics.test.ts -t "consumo informado"`
