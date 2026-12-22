# Dossier — 0026-exemplos-criados-pela-ia

**Exemplos criados pela IA** · lane product

**Why.** O agente cria a tabela de exemplos quando o pedido pede o mesmo caminho com dados diferentes

## What changed

- modo-agente: Quando o pedido cobre o mesmo caminho com dados diferentes, o sistema deve salvar o teste com a tabela de exemplos proposta pela IA e avisar quais linhas ainda não foram executadas.
- modo-agente: O sistema não deve perder o caminho percorrido quando a tabela proposta não combina com os passos; deve salvar o teste sem ela e dizer o motivo.

## How it is known to work

- modo-agente: A primeira linha da tabela refaz o caminho percorrido, e uma tabela que não combina é recusada com o motivo — `test/data.test.ts`
- modo-agente: O teste criado pela IA com exemplos roda todas as linhas sem chamar a IA — `test/e2e-parallel.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Tabela proposta pela IA | `npx vitest run test/data.test.ts test/steps.test.ts` | 1 |

## Scope

- src/shared/data.ts
- src/main/agents/protocol.ts
- src/main/automation.ts
- test/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
