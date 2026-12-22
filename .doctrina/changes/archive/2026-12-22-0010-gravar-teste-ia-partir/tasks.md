# Tasks — Change 0010-gravar-teste-ia-partir

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0010-gravar-teste-ia-partir` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Captura na página e conversão em passos
  Files: src/main/**, src/shared/**
  Verify: npx vitest run test/recording.test.ts
- [x] Painel de gravação e prova no aplicativo
  Files: src/preload/index.ts, src/renderer/src/**, test/**, README.md
  Verify: npm run build
