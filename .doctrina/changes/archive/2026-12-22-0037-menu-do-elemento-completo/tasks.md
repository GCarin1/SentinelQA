# Tasks — Change 0037-menu-do-elemento-completo

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0037-menu-do-elemento-completo` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Acessibilidade do elemento, medidas, estilos e contraste
  Files: src/main/**, src/shared/**, src/renderer/src/**, src/preload/index.ts, test/**
  Verify: xvfb-run -a npx vitest run test/e2e-element-tools.test.ts test/element-style.test.ts
- [x] Simular falha na API do elemento e criar teste a partir dele, com README
  Files: src/main/**, src/shared/**, src/renderer/src/**, src/preload/index.ts, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-element-tools.test.ts test/e2e-element-menu.test.ts
