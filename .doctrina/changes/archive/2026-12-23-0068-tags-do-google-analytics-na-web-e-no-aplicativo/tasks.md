# Tasks — Change 0068-tags-do-google-analytics-na-web-e-no-aplicativo

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0068-tags-do-google-analytics-na-web-e-no-aplicativo` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Ler os eventos na web e no aplicativo, e mostrar com relato de bug
  Files: src/shared/analytics.ts, src/shared/analytics-rules.ts, src/main/android/tags.ts, src/main/browsers/embedded.ts, src/main/browsers/external.ts, src/renderer/src/TagList.tsx, src/renderer/src/LogsPanel.tsx, src/renderer/src/AppPage.tsx, README.md
  Verify: npm run build && xvfb-run -a npx vitest run test/analytics.test.ts test/android-driver.test.ts
- [x] Conferir um evento em um teste, na gravação, no agente e no código exportado
  Files: src/shared/steps.ts, src/main/driver.ts, src/main/android/driver.ts, src/main/recorder.ts, src/main/agents/protocol.ts, src/shared/project-code.ts, test/e2e-tags.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-tags.test.ts test/project-files.test.ts
