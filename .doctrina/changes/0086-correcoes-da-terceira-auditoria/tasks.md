# Tasks — Change 0086-correcoes-da-terceira-auditoria

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0086-correcoes-da-terceira-auditoria` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Agente: endereços, orientações, conclusão e interrupção
  Files: src/main/automation.ts, src/main/browsers/port.ts, src/main/browsers/embedded.ts, src/main/browsers/external.ts, src/main/ide/tools.ts, src/renderer/src/AgentPanel.tsx, test/reuse.test.ts, test/e2e-agent-orders.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/reuse.test.ts test/e2e-agent-orders.test.ts
- [x] Gravação e exemplos
  Files: src/main/recorder-script.ts, src/shared/recording.ts, src/shared/data.ts, src/renderer/src/debugging.ts, test/data.test.ts, test/e2e-record-gaps.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/data.test.ts test/e2e-record-gaps.test.ts
- [x] Documentos, cobertura, observabilidade e atualização
  Files: src/shared/coverage.ts, src/shared/openapi.ts, src/main/index.ts, src/main/updater.ts, src/renderer/src/CoveragePage.tsx, src/renderer/src/KnowledgePage.tsx, src/renderer/src/repeated-docs.ts, src/renderer/src/ObservabilityPage.tsx, test/coverage.test.ts, test/openapi.test.ts, test/update-race.test.ts, test/e2e-ui.test.ts, test/storage.test.ts, README.md
  Verify: npm run build && xvfb-run -a npx vitest run test/coverage.test.ts test/openapi.test.ts test/update-race.test.ts test/e2e-ui.test.ts
