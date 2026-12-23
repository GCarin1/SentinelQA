# Tasks — Change 0072-depurar-e-editar-um-teste-ao-vivo

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0072-depurar-e-editar-um-teste-ao-vivo` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Execução de um passo por vez, com a edição ao vivo
  Files: src/main/automation.ts, src/main/index.ts, src/main/android/driver.ts, src/main/browsers/embedded.ts, src/renderer/src/debugging.ts, src/renderer/src/DebugPanel.tsx, src/renderer/src/TestBuilder.tsx, src/renderer/src/building.ts, README.md, test/debugging.test.ts, test/e2e-debug.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/debugging.test.ts test/e2e-debug.test.ts
