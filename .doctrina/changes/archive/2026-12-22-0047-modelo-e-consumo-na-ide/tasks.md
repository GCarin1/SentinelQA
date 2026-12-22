# Tasks — Change 0047-modelo-e-consumo-na-ide

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0047-modelo-e-consumo-na-ide` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Escolha do modelo, arquivo do agente e estimativa
  Files: src/**, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/ide-model.test.ts test/metrics.test.ts test/e2e-ide.test.ts
