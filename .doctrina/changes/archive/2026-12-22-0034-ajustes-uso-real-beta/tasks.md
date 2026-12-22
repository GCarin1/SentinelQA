# Tasks — Change 0034-ajustes-uso-real-beta

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0034-ajustes-uso-real-beta` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Seletores estáveis, sessão por teste, diagnóstico do elemento e documentos protegidos
  Files: src/shared/**, src/main/**, src/preload/**, test/**
  Verify: npx vitest run test/documents.test.ts test/recording.test.ts test/data.test.ts test/profile.test.ts
- [x] Reexecutar um login gravado, chamadas 200 interrompidas e campos repetidos, no aplicativo
  Files: src/main/**, src/shared/**, src/renderer/**, test/**
  Verify: xvfb-run -a npx vitest run test/e2e-replay.test.ts
- [x] Página Testes: abas, exibição da execução, pastas e seleção múltipla
  Files: src/renderer/**, src/shared/**, src/main/**, src/preload/**, test/**
  Verify: xvfb-run -a npx vitest run test/e2e-organize.test.ts
- [x] IA, duração, andamento e fim do agente, e IDE de destino das tarefas
  Files: src/renderer/**, src/shared/**, src/main/**, src/preload/**, test/**
  Verify: xvfb-run -a npx vitest run test/e2e-agent-control.test.ts
- [x] Versão mais nova, canal, faixa no topo, busca em Sobre e README
  Files: src/shared/**, src/main/**, src/renderer/**, src/preload/**, scripts/**, test/**, README.md
  Verify: npx vitest run test/updates.test.ts
