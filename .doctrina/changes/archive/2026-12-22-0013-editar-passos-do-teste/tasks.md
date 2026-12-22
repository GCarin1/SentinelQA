# Tasks — Change 0013-editar-passos-do-teste

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0013-editar-passos-do-teste` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Regras de um teste editado
  Files: src/shared/**, src/main/**
  Verify: npx vitest run test/editing.test.ts
- [x] Editor e prova no aplicativo
  Files: src/preload/index.ts, src/renderer/src/**, test/**, README.md
  Verify: npm run build
