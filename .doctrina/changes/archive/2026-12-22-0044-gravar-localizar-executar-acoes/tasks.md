# Tasks — Change 0044-gravar-localizar-executar-acoes

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0044-gravar-localizar-executar-acoes` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Motor, gravação, avisos e README
  Files: src/main/**, src/shared/recording.ts, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/shadow.test.ts test/locators.test.ts test/e2e-shadow.test.ts
