# Tasks — Change 0098-conferir-tempo-pagina-passo

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0098-conferir-tempo-pagina-passo` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Medir a página e guardar as medidas da execução
  Files: src/shared/page-time.ts, src/main/driver.ts, src/main/automation.ts, src/main/store.ts
  Verify: npx vitest run test/page-time.test.ts
- [x] Oferecer o passo no editor, no agente, na IDE e no código exportado, e mostrar o histórico
  Files: src/renderer/src/PageTimes.tsx, src/renderer/src/StepFields.tsx, src/main/support, src/main/agents/protocol.ts
  Verify: npx vitest run test/automation-code.test.ts test/budget.test.ts
