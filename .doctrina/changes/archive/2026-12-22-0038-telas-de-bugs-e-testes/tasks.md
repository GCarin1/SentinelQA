# Tasks — Change 0038-telas-de-bugs-e-testes

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0038-telas-de-bugs-e-testes` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Imagem do elemento nos bugs do agente, miniaturas, vistos ao abrir e ações em lote no banco
  Files: src/main/**, src/shared/**, src/preload/index.ts, test/**
  Verify: npx vitest run test/bug-list.test.ts test/bug-groups.test.ts test/agent.test.ts
- [x] Página Bugs com lista larga, detalhe sob demanda, filtros e ações em lote
  Files: src/renderer/src/**, src/main/**, src/shared/**, test/**
  Verify: xvfb-run -a npx vitest run test/e2e-bugs.test.ts test/e2e-bug-status.test.ts
- [x] Página Testes na mesma estrutura, fim do agente com Ver os bugs e README
  Files: src/renderer/src/**, src/main/**, src/shared/**, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-tests-list.test.ts test/e2e-organize.test.ts
