# Tasks — Change 0050-orcamento-de-contexto

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0050-orcamento-de-contexto` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Ler o consumo de cada conexão e somá-lo na execução
  Files: src/main/agents/connectors.ts, src/main/agents/api.ts, src/shared/types.ts, src/main/automation.ts, src/main/index.ts, test/api-connectors.test.ts, test/connectors.test.ts
  Verify: npx vitest run test/api-connectors.test.ts test/connectors.test.ts
- [ ] Marcar a parte fixa do pedido do agente para cache na Anthropic
  Files: src/main/agents/protocol.ts, src/main/agents/api.ts, src/main/automation.ts, test/api-connectors.test.ts, test/budget.test.ts
  Verify: npx vitest run test/api-connectors.test.ts test/budget.test.ts
- [ ] Mostrar entrada, saída e cache na observabilidade
  Files: src/renderer/src/ObservabilityPage.tsx, src/shared/metrics.ts, test/metrics.test.ts, test/e2e-data.test.ts
  Verify: xvfb-run -a npx vitest run test/metrics.test.ts test/e2e-data.test.ts
