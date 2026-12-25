# Tasks — Change 0094-guardar-valor-resposta-passo

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0094-guardar-valor-resposta-passo` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Guardar e usar o valor na execução, no agente, na IDE e no editor
  Files: src/main/driver.ts, src/shared/data.ts, src/shared/editing.ts, src/renderer/src/StepFields.tsx
  Verify: npx vitest run test/keep-value.test.ts test/api-step.test.ts
- [x] Levar o valor guardado ao código exportado nas seis ferramentas
  Files: src/shared/steps.ts, src/shared/project-code.ts, src/shared/automation-code.ts, src/main/support
  Verify: npx vitest run test/automation-code.test.ts test/exported-code.test.ts
