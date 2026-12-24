# Tasks — Change 0090-exportar-automacao-em-outras-linguagens

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0090-exportar-automacao-em-outras-linguagens` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Gerador das cinco linguagens e arquivos de apoio
  Files: src/shared/automation-code.ts, src/shared/automation.ts, src/shared/project-code.ts, src/main/exporter.ts, src/main/driver-scripts.ts, src/main/support/, test/automation-code.test.ts, test/automation-sample.ts
  Verify: npx vitest run test/automation-code.test.ts
- [x] Janela que escolhe a linguagem
  Files: src/renderer/src/ExportDialog.tsx, src/renderer/src/TestsPage.tsx, src/renderer/src/TestDetail.tsx, src/renderer/src/styles/telas.css, src/shared/types.ts, src/main/index.ts, src/preload/index.ts, test/e2e-tests-list.test.ts, test/e2e-agent.test.ts
  Verify: npx tsc --noEmit
- [x] README explica as linguagens e os limites
  Files: README.md
  Verify: grep -q 'Robot Framework' README.md
