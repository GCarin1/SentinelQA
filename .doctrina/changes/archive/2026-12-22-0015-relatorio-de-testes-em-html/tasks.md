# Tasks — Change 0015-relatorio-de-testes-em-html

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0015-relatorio-de-testes-em-html` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Relatório
  Files: src/shared/**, src/main/**
  Verify: npx vitest run test/report-tests.test.ts
- [x] Botão e prova no aplicativo
  Files: src/preload/index.ts, src/renderer/src/**, test/**, README.md
  Verify: npm run build
