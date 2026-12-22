# Tasks — Change 0032-ferramentas-de-api-cobertura-acessibilidade-e

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0032-ferramentas-de-api-cobertura-acessibilidade-e` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Rede: filtro, detalhe, cURL, HAR, teste a partir da requisição e campos do JSON
  Files: src/shared/**, src/main/**, src/preload/**, test/**
  Verify: npx vitest run test/network.test.ts test/api-step.test.ts test/steps.test.ts test/data.test.ts
- [x] Simulação de respostas, etiquetas, cobertura e comparação visual no motor e no perfil
  Files: src/shared/**, src/main/**, test/**
  Verify: npx vitest run test/simulate.test.ts test/coverage.test.ts test/visual.test.ts test/profile.test.ts test/agent.test.ts
- [x] Telas de Rede, Console, Acessibilidade, Testes e Cobertura, prova no aplicativo e README
  Files: src/renderer/**, src/main/**, src/preload/**, test/**, README.md, package.json, package-lock.json
  Verify: xvfb-run -a npx vitest run test/e2e-api.test.ts test/e2e-quality.test.ts
