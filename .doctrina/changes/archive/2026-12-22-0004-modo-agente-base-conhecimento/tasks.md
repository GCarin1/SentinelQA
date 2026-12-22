# Tasks — Change 0004-modo-agente-base-conhecimento

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0004-modo-agente-base-conhecimento` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Motor de automação sobre navegador embutido e externos
  Files: src/main/browsers, src/main/driver.ts, src/main/driver-scripts.ts, src/shared/browsers.ts, src/shared/steps.ts
  Verify: npm run typecheck
- [x] Agentes em paralelo, base de conhecimento e testes salvos
  Files: src/main/automation.ts, src/main/agents, src/main/store.ts, src/main/index.ts, src/main/exporter.ts, src/shared, src/preload
  Verify: npm test
- [x] Telas Agente, Testes e Conhecimento
  Files: src/renderer, test
  Verify: npm run build && xvfb-run -a npm run test:e2e
