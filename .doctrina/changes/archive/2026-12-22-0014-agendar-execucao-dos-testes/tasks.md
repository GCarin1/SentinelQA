# Tasks — Change 0014-agendar-execucao-dos-testes

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0014-agendar-execucao-dos-testes` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Cálculo do horário, execução em grupo e aviso
  Files: src/shared/**, src/main/**
  Verify: npx vitest run test/schedule.test.ts
- [x] Agendamento na interface e prova no aplicativo
  Files: src/preload/index.ts, src/renderer/src/**, test/**, README.md
  Verify: npm run build
