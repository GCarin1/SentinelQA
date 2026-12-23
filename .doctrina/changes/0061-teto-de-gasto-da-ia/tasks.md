# Tasks — Change 0061-teto-de-gasto-da-ia

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0061-teto-de-gasto-da-ia` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Regras dos limites, custo pelo preço informado, soma do mês e parada do agente
  Files: src/main/**, src/shared/**, src/preload/index.ts, test/**
  Verify: npx vitest run test/spending.test.ts
- [ ] Limites e preços em Configurações, avisos e decisão no painel do agente, e README
  Files: src/renderer/src/**, src/main/**, src/shared/**, src/preload/index.ts, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-spending.test.ts
