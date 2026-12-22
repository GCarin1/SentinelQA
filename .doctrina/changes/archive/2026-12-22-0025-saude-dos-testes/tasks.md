# Tasks — Change 0025-saude-dos-testes

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0025-saude-dos-testes` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Números por teste e tela
  Files: src/shared/metrics.ts, src/main/index.ts, src/renderer/src/**, test/metrics.test.ts, test/e2e-examples.test.ts, README.md
  Verify: npx vitest run test/metrics.test.ts
