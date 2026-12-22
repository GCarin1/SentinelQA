# Tasks — Change 0017-ambientes-de-teste

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0017-ambientes-de-teste` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Trocar endereços na execução e registrar o ambiente
  Files: src/shared/**, src/main/**
  Verify: npx vitest run test/environments.test.ts
- [x] Interface e prova no aplicativo
  Files: src/preload/index.ts, src/renderer/src/**, test/**, README.md
  Verify: npm run build
