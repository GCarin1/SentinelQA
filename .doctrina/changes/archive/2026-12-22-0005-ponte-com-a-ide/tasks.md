# Tasks — Change 0005-ponte-com-a-ide

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0005-ponte-com-a-ide` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Servidor MCP e canal local autenticado
  Files: src/bridge/**, src/main/ide/**, src/shared/ide.ts, src/main/automation.ts
  Verify: npm run typecheck
- [x] Fila de tarefas, conexão com as IDEs e página IDE
  Files: src/main/store.ts, src/main/index.ts, src/preload/index.ts, src/renderer/src/**
  Verify: npx vitest run test/ide.test.ts
- [x] Prova de ponta a ponta com a configuração gravada pela interface
  Files: test/e2e-ide.test.ts, test/app.ts, README.md
  Verify: npm run build
