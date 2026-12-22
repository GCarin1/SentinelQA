# Tasks — Change 0021-buscar-duplicar-e-repetir-falhas

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0021-buscar-duplicar-e-repetir-falhas` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Execução em grupo pelos testes escolhidos
  Files: src/shared/**, src/main/**
  Verify: npx vitest run test/batch.test.ts
- [x] Interface e prova no aplicativo
  Files: src/preload/index.ts, src/renderer/src/**, test/**, README.md
  Verify: npm run build
