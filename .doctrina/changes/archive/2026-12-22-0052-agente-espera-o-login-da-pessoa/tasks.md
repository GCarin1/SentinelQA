# Tasks — Change 0052-agente-espera-o-login-da-pessoa

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0052-agente-espera-o-login-da-pessoa` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Pausa, aviso, continuação e sessão mantida
  Files: src/main/automation.ts, src/main/agents/protocol.ts, src/main/browsers/external.ts, src/renderer/src/AgentPanel.tsx, test/e2e-login-wait.test.ts
  Verify: xvfb-run -a npx vitest run test/e2e-login-wait.test.ts test/agent.test.ts
