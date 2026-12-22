# Tasks — Change 0048-conhecimento-aprendido-pelo-agente

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0048-conhecimento-aprendido-pelo-agente` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Aprendizados, dados do ambiente, tela e README
  Files: src/**, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/lessons.test.ts test/profile.test.ts test/e2e-lessons.test.ts
