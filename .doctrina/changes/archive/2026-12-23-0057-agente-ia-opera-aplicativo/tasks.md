# Tasks — Change 0057-agente-ia-opera-aplicativo

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0057-agente-ia-opera-aplicativo` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Leitura da tela e vocabulário do agente no aplicativo
  Files: src/main/android/agent.ts, src/main/agents/protocol.ts, src/shared/reuse.ts
  Verify: npx vitest run test/app-agent.test.ts test/reuse.test.ts
- [x] Motor do agente, reserva do celular e telas
  Files: src/main/automation.ts, src/main/android/index.ts, src/renderer/src/AgentPanel.tsx, src/renderer/src/AgentPhone.tsx
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-android-agent.test.ts
