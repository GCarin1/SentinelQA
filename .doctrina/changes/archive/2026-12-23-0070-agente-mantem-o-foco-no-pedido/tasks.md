# Tasks — Change 0070-agente-mantem-o-foco-no-pedido

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0070-agente-mantem-o-foco-no-pedido` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Login repetido entre cenários, lembrete do pedido, fim das repetições e divisão em vários agentes
  Files: src/main/agents/focus.ts, src/main/agents/protocol.ts, src/main/automation.ts, src/main/driver.ts, src/main/driver-scripts.ts, src/main/browsers/embedded.ts, test/focus.test.ts, test/e2e-agent-focus.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/focus.test.ts test/e2e-agent-focus.test.ts
