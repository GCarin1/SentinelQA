# Tasks — Change 0064-navegador-ja-aberto

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0064-navegador-ja-aberto` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Ligação, autorização e abas próprias
  Files: src/main/browsers/**, src/shared/**, test/**
  Verify: npx vitest run test/open-browser.test.ts
- [x] Escolha, passo a passo, aviso e desligar na tela
  Files: src/renderer/src/**, src/main/**, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-open-browser.test.ts
