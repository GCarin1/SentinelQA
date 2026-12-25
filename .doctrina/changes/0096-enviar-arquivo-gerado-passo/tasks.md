# Tasks — Change 0096-enviar-arquivo-gerado-passo

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0096-enviar-arquivo-gerado-passo` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Gerar, enviar e gravar o arquivo
  Files: src/shared/test-file.ts, src/main/browsers/upload.ts, src/main/driver.ts, src/main/recorder-script.ts
  Verify: npx vitest run test/test-file.test.ts test/recording.test.ts
- [x] Oferecer o passo no editor, no agente, na IDE e no código exportado
  Files: src/renderer/src/StepFields.tsx, src/main/agents/protocol.ts, src/shared/automation-code.ts, src/main/support
  Verify: npx vitest run test/automation-code.test.ts test/budget.test.ts
