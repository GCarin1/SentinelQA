# Tasks — Change 0093-mudar-tela-valor-item

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0093-mudar-tela-valor-item` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->


- [x] Achar o campo e trocar o valor
  Files: src/shared/change-value.ts, test/change-value.test.ts
  Verify: npx vitest run test/change-value.test.ts
- [x] Simular, recarregar e conferir na página
  Files: src/main/value-change.ts, src/main/browsers/embedded.ts, src/main/index.ts, src/renderer/src/ValuePanel.tsx, test/e2e-change-value.test.ts
  Verify: npx tsc --noEmit
