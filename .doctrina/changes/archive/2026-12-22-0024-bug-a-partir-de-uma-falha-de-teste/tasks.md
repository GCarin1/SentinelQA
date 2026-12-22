# Tasks — Change 0024-bug-a-partir-de-uma-falha-de-teste

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0024-bug-a-partir-de-uma-falha-de-teste` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Relato montado a partir da falha, sem senhas
  Files: src/shared/**, src/main/**, test/**
  Verify: npx vitest run
- [x] Ação na página Testes e prova no aplicativo
  Files: src/preload/index.ts, src/renderer/src/**, test/**, README.md
  Verify: npm run build
