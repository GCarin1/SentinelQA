# Tasks — Change 0091-codigo-exportado-fiel-e-melhorias-de-uso

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0091-codigo-exportado-fiel-e-melhorias-de-uso` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Código exportado com as conferências do aplicativo
  Files: src/shared/page-code.ts, src/shared/steps.ts, src/shared/project-code.ts, src/main/exporter.ts, src/main/profile.ts, test/exported-code.test.ts
  Verify: npx vitest run test/exported-code.test.ts test/methods.test.ts test/steps.test.ts
- [x] Gravação interrompida e atualização do código ao abrir
  Files: src/main/project-files.ts, src/main/projects.ts, test/project-files.test.ts, test/project-store.test.ts
  Verify: npx vitest run test/project-files.test.ts test/project-store.test.ts
- [x] Atalhos de uso nas telas
  Files: src/renderer/src/SettingsPage.tsx, src/renderer/src/TestsPage.tsx, src/renderer/src/BugDetail.tsx, src/renderer/src/AgentPanel.tsx, src/renderer/src/CoveragePage.tsx, test/e2e-settings.test.ts
  Verify: npx tsc --noEmit
