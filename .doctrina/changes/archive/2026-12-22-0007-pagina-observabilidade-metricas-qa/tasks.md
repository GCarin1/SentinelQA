# Tasks — Change 0007-pagina-observabilidade-metricas-qa

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0007-pagina-observabilidade-metricas-qa` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Cálculo das métricas e página
  Files: src/shared/metrics.ts, src/shared/types.ts, src/main/index.ts, src/main/store.ts, src/preload/index.ts, src/renderer/src/**
  Verify: npx vitest run test/metrics.test.ts
- [x] Prova no aplicativo e documentação
  Files: test/e2e-data.test.ts, test/e2e-agent.test.ts, test/metrics.test.ts, README.md
  Verify: npm run build
