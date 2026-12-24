# Tasks — Change 0092-corrigir-defeitos-rodada-exploratoria

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0092-corrigir-defeitos-rodada-exploratoria` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Edições que não se perdem e ações que não se repetem
  Files: src/renderer/src/unsaved.ts, src/renderer/src/bridge.ts, src/renderer/src/TestsPage.tsx, src/renderer/src/ReportPanel.tsx, src/renderer/src/ScreensPage.tsx, src/renderer/src/SuitesPage.tsx, src/renderer/src/FlowsPage.tsx, test/e2e-unsaved.test.ts
  Verify: npx tsc --noEmit
- [x] Restaurar descarte, nomes de branch e projeto danificado
  Files: src/main/versions.ts, src/main/git.ts, src/main/project-files.ts, test/git-write.test.ts, test/project-files.test.ts
  Verify: npx vitest run test/git-write.test.ts test/project-files.test.ts
- [x] Regras com sinais diferentes e bloco de código aberto
  Files: src/shared/coverage.ts, src/shared/markdown.ts, test/coverage.test.ts, test/report.test.ts
  Verify: npx vitest run test/coverage.test.ts test/report.test.ts
