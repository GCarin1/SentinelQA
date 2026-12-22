# Tasks — Change 0019-esquema-do-cenario-com-exemplos

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0019-esquema-do-cenario-com-exemplos` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Tabela, execução por linha e exportação
  Files: src/shared/**, src/main/**
  Verify: npx vitest run test/data.test.ts
- [x] Interface e prova no aplicativo
  Files: src/preload/index.ts, src/renderer/src/**, test/**, README.md
  Verify: npm run build
