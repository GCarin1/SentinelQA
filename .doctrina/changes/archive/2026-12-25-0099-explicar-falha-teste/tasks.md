# Tasks — Change 0099-explicar-falha-teste

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0099-explicar-falha-teste` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Guardar as chamadas, os erros e o texto da página na falha, e pedir a causa à IA
  Files: src/shared/failure.ts, src/main/agents/failure.ts, src/main/automation.ts, src/main/store.ts
  Verify: npx vitest run test/failure.test.ts
- [x] Mostrar a sugestão e a decisão da pessoa no teste e no relatório
  Files: src/renderer/src/FailureCause.tsx, src/renderer/src/TestDetail.tsx, src/shared/report.ts
  Verify: npm run typecheck
