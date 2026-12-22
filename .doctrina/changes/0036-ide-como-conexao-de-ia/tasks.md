# Tasks — Change 0036-ide-como-conexao-de-ia

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0036-ide-como-conexao-de-ia` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Escuta, resposta, espera e cancelamento de pedidos pela ponte, com a IDE como conexão
  Files: src/main/**, src/shared/**, src/bridge/**, src/preload/index.ts, test/**
  Verify: npx vitest run test/ide.test.ts test/ide-connector.test.ts
- [ ] IDE no seletor de todas as telas, modo agente pela IDE, Usar só a IDE e fim da página IDE
  Files: src/renderer/src/**, src/main/**, src/shared/**, src/preload/index.ts, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-ide.test.ts test/e2e-agent-control.test.ts
