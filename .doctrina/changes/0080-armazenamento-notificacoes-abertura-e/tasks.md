# Tasks — Change 0080-armazenamento-notificacoes-abertura-e

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0080-armazenamento-notificacoes-abertura-e` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Armazenamento, avisos, abertura e diagnóstico
  Files: README.md, src/main/automation.ts, src/main/autostart.ts, src/main/diagnostic.ts, src/main/index.ts, src/main/notices.ts, src/main/projects.ts, src/main/storage.ts, src/main/store.ts, src/main/vault.ts, src/preload/index.ts, src/renderer/src/AgentPanel.tsx, src/renderer/src/AgentSpending.tsx, src/renderer/src/App.tsx, src/renderer/src/EnvironmentBand.tsx, src/renderer/src/SettingsPage.tsx, src/renderer/src/TestDetail.tsx, src/renderer/src/TestsPage.tsx, src/renderer/src/main.tsx, src/renderer/src/settings/DiagnosticBlock.tsx, src/renderer/src/settings/NoticesBlock.tsx, src/renderer/src/settings/StartBlock.tsx, src/renderer/src/settings/StorageBlock.tsx, src/renderer/src/settings/common.tsx, src/renderer/src/styles/telas.css, src/shared/diagnostic.ts, src/shared/notices.ts, src/shared/storage.ts, src/shared/types.ts, test/diagnostic.test.ts, test/e2e-aplicativo.test.ts, test/e2e-spending.test.ts, test/notices.test.ts, test/storage.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/storage.test.ts test/notices.test.ts test/diagnostic.test.ts test/e2e-aplicativo.test.ts
