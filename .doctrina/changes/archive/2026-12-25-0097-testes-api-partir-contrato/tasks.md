# Tasks — Change 0097-testes-api-partir-contrato

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0097-testes-api-partir-contrato` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Ler o contrato e montar os casos
  Files: src/shared/contract.ts, src/shared/openapi.ts, src/shared/editing.ts
  Verify: npx vitest run test/contract.test.ts test/openapi.test.ts
- [x] Escolher os casos na tela e criar os testes ligados à cobertura
  Files: src/renderer/src/ContractDialog.tsx, src/renderer/src/TestsPage.tsx, src/main/index.ts
  Verify: npx vitest run test/automation-code.test.ts
