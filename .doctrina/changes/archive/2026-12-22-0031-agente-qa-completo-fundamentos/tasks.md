# Tasks — Change 0031-agente-qa-completo-fundamentos

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0031-agente-qa-completo-fundamentos` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Métodos: extração, reuso, execução, correção, perfil e exportação
  Files: src/shared/**, src/main/**, test/**
  Verify: npx vitest run test/methods.test.ts test/profile.test.ts test/steps.test.ts
- [x] Agente: fundamentos, plano, contexto, vários cenários, negativos e dúvidas
  Files: src/shared/**, src/main/**, src/preload/**, test/**
  Verify: npx vitest run test/agent.test.ts test/steps.test.ts
- [x] Telas de contexto, dúvidas e métodos, prova no aplicativo e README
  Files: src/renderer/**, src/shared/**, src/main/**, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-qa.test.ts
