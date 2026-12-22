# Tasks — Change 0028-revisao-de-design-e-ux

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0028-revisao-de-design-e-ux` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Base visual, estrutura e navegador
  Files: src/renderer/src/**, src/main/browsers/embedded.ts, src/main/browsers/port.ts, src/main/index.ts, src/preload/index.ts, src/shared/types.ts
  Verify: npm run typecheck
- [x] Comparação de períodos e agrupamento por semana
  Files: src/shared/metrics.ts, src/renderer/src/ObservabilityPage.tsx, test/metrics.test.ts
  Verify: npx vitest run test/metrics.test.ts
- [x] Testes da interface nova e dos caminhos que mudaram
  Files: test/e2e*.ts, test/app.ts
  Verify: xvfb-run -a npx vitest run test/e2e-ui.test.ts
