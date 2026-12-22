# Tasks — Change 0051-teto-por-pedido-de-ia

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0051-teto-por-pedido-de-ia` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Orçamento, montador, telas, README
  Files: src/**, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/budget.test.ts test/agent.test.ts test/e2e-lessons.test.ts test/e2e-ide.test.ts
