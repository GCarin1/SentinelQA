# Tasks — Change 0075-refinamento-de-design-da-auditoria

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0075-refinamento-de-design-da-auditoria` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Lista de testes, painel de registros, agente e erro de página
  Files: src/renderer/src/TestsPage.tsx, src/renderer/src/LogsPanel.tsx, src/renderer/src/AgentPanel.tsx, src/renderer/src/BrowserPage.tsx, src/main/browsers/embedded.ts, src/renderer/src/styles/telas.css, test/e2e-audit.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-audit.test.ts
- [x] Avisos, atalho de busca, fluxos, versões, configurações e cobertura
  Files: src/renderer/src/App.tsx, src/renderer/src/TestDetail.tsx, src/renderer/src/FlowsPage.tsx, src/renderer/src/ChangesView.tsx, src/renderer/src/SettingsPage.tsx, src/renderer/src/CoveragePage.tsx, src/renderer/src/BugsPage.tsx, src/renderer/src/ObservabilityPage.tsx, src/renderer/src/VersionsPage.tsx, src/renderer/src/TestBuilder.tsx, test/e2e-qa.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-qa.test.ts test/e2e-audit.test.ts
