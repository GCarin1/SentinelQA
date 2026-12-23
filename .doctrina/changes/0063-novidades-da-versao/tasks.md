# Tasks — Change 0063-novidades-da-versao

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0063-novidades-da-versao` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Leitura das notas, botão e seção
  Files: src/**, test/notes.test.ts, test/e2e-lessons.test.ts, README.md
  Verify: npx vitest run test/notes.test.ts
- [ ] Uso na tela
  Files: test/e2e-lessons.test.ts
  Verify: xvfb-run -a npx vitest run test/e2e-lessons.test.ts
