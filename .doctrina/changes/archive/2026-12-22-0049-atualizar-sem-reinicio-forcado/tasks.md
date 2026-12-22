# Tasks — Change 0049-atualizar-sem-reinicio-forcado

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0049-atualizar-sem-reinicio-forcado` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Atualizador e faixa
  Files: src/**, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/updater.test.ts test/updates.test.ts test/e2e-lessons.test.ts
