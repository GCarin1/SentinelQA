# Tasks — Change 0018-historico-e-testes-instaveis

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0018-historico-e-testes-instaveis` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Histórico por teste e regra de instabilidade
  Files: src/shared/**, src/main/**
  Verify: npx vitest run test/test-history.test.ts
- [x] Interface e prova no aplicativo
  Files: src/preload/index.ts, src/renderer/src/**, test/**, README.md
  Verify: npm run build
