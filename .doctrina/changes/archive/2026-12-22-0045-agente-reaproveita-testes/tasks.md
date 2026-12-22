# Tasks — Change 0045-agente-reaproveita-testes

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0045-agente-reaproveita-testes` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Caminhos salvos, senha, repetição de pedido e README
  Files: src/main/**, src/shared/**, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/reuse.test.ts test/agent.test.ts test/e2e-reuse.test.ts
