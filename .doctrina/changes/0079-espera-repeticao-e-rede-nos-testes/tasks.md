# Tasks — Change 0079-espera-repeticao-e-rede-nos-testes

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0079-espera-repeticao-e-rede-nos-testes` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Espera, repetição e rede na execução, na tela e nos relatórios
  Files: README.md, src/main/android/driver.ts, src/main/automation.ts, src/main/browsers/embedded.ts, src/main/browsers/external.ts, src/main/browsers/port.ts, src/main/driver.ts, src/main/ide/tools.ts, src/main/index.ts, src/main/profile.ts, src/main/store.ts, src/preload/index.ts, src/renderer/src/BrowserPage.tsx, src/renderer/src/BugDetail.tsx, src/renderer/src/BugForm.tsx, src/renderer/src/DataPage.tsx, src/renderer/src/LogsPanel.tsx, src/renderer/src/ObservabilityPage.tsx, src/renderer/src/RunOptions.tsx, src/renderer/src/SuitesPage.tsx, src/renderer/src/TestDetail.tsx, src/renderer/src/TestHistory.tsx, src/renderer/src/TestsPage.tsx, src/renderer/src/WatchBar.tsx, src/renderer/src/settings/RunBlock.tsx, src/renderer/src/styles/telas.css, src/renderer/src/ui/Zoom.tsx, src/shared/condition.ts, src/shared/environments.ts, src/shared/history.ts, src/shared/markdown.ts, src/shared/methods.ts, src/shared/report.ts, src/shared/schedule.ts, src/shared/steps.ts, src/shared/test-bug.ts, src/shared/test-list.ts, src/shared/types.ts, test/e2e-execution.test.ts, test/execution.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/execution.test.ts test/e2e-execution.test.ts
