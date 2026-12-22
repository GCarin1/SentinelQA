# Tasks — Change 0046-interromper-chega-na-ide

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0046-interromper-chega-na-ide` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Fim da escuta ao interromper ou cancelar, e README
  Files: src/main/**, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/ide-connector.test.ts test/e2e-ide.test.ts
