# Tasks — Change 0002-navegador-embutido

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0002-navegador-embutido` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Processo principal e navegador
  Files: src/main/index.ts, src/main/browser.ts, src/main/inspect-element.ts, src/main/image.ts, src/preload/**, electron.vite.config.ts, tsconfig.json, vitest.config.mts
  Verify: npm run typecheck
- [x] Interface do navegador
  Files: src/renderer/**, src/shared/types.ts
  Verify: npm run build
- [x] Teste ponta a ponta
  Files: test/e2e.test.ts
  Verify: xvfb-run -a npm run test:e2e
