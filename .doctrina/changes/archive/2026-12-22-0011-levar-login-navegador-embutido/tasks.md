# Tasks — Change 0011-levar-login-navegador-embutido

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0011-levar-login-navegador-embutido` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Leitura do login e abertura do navegador externo com ele
  Files: src/main/**, src/shared/**
  Verify: npx vitest run test/login.test.ts
- [x] Opções na interface e prova no aplicativo
  Files: src/renderer/src/**, test/**, README.md
  Verify: npm run build
