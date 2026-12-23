# Tasks — Change 0071-agentes-lado-a-lado

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0071-agentes-lado-a-lado` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Visão lado a lado, um só ao clicar, título e trabalho sem janela
  Files: src/renderer/src/AgentGrid.tsx, src/renderer/src/AgentPanel.tsx, src/renderer/src/App.tsx, src/renderer/src/styles/telas.css, src/main/automation.ts, src/shared/types.ts, README.md, test/e2e-agent-focus.test.ts, test/e2e-parallel.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-agent-focus.test.ts test/e2e-parallel.test.ts
