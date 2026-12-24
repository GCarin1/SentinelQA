# Tasks — Change 0088-corrigir-defeitos-provados-regressao

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0088-corrigir-defeitos-provados-regressao` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Dados: relatório, perfil, regras e requisição
  Files: src/shared/report.ts, src/shared/data.ts, src/shared/network.ts, src/main/profile.ts, src/main/store.ts, src/main/index.ts, test/regression.test.ts
  Verify: npx vitest run test/regression.test.ts
- [ ] Telas
  Files: src/renderer/src/AgentPanel.tsx, src/renderer/src/TestBuilder.tsx, src/renderer/src/styles/telas.css, test/e2e-agent-focus.test.ts, test/e2e-agent-control.test.ts, test/e2e-audit.test.ts, test/e2e-parallel.test.ts, test/e2e-project-style.test.ts
  Verify: npm run typecheck
