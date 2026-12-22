# Dossier — 0050-orcamento-de-contexto

**Orçamento de contexto** · lane product

**Why.** O agente reenvia as mesmas instruções e referências a cada rodada e paga o preço cheio por elas. O consumo que as APIs informam é descartado, então a economia não pode ser medida. O teto por pedido saiu na 0051; aqui ficam as duas partes que mudam os conectores.

## What changed

- conectores-de-agente: Quando uma conexão informa o consumo, o sistema deve registrar os tokens de entrada, de saída e reaproveitados do cache informados por ela.
- conectores-de-agente: Quando o agente conversa com a API da Anthropic, o sistema deve marcar o começo fixo do pedido para reaproveitamento entre rodadas.
- conectores-de-agente: O sistema não deve guardar no registro de consumo o texto do pedido, a resposta ou a chave.

## How it is known to work

- conectores-de-agente: Cada conexão registra o consumo que informou, e a ausência dele não vira zero — `test/api-connectors.test.ts`
- conectores-de-agente: O pedido à Anthropic leva a marca de cache no fim da parte fixa, e só no agente — `test/api-connectors.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Ler o consumo de cada conexão e somá-lo na execução | `npx vitest run test/api-connectors.test.ts test/connectors.test.ts` | 1 |
| 2. Marcar a parte fixa do pedido do agente para cache na Anthropic | `npx vitest run test/api-connectors.test.ts test/budget.test.ts` | 1 |
| 3. Mostrar entrada, saída e cache na observabilidade | `xvfb-run -a npx vitest run test/metrics.test.ts test/e2e-data.test.ts` | 1 |

## Scope

- src/main/agents/connectors.ts
- src/main/agents/api.ts
- src/shared/types.ts
- src/main/automation.ts
- src/main/index.ts
- test/api-connectors.test.ts
- test/connectors.test.ts
- src/main/agents/protocol.ts
- test/budget.test.ts
- src/renderer/src/ObservabilityPage.tsx
- src/shared/metrics.ts
- test/metrics.test.ts
- test/e2e-data.test.ts

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-22 (Risk: high) — conectores-de-agente

## Cost

- not measured
