# Tasks — Change 0095-duplo-clique-passar-mouse

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0095-duplo-clique-passar-mouse` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Executar e gravar os passos do mouse no embutido e no Chrome
  Files: src/main/driver.ts, src/main/browsers, src/main/recorder-script.ts, src/shared/recording.ts, src/shared/editing.ts
  Verify: npx vitest run test/recording.test.ts test/editing.test.ts
- [x] Oferecer os passos no editor, no agente e na IDE
  Files: src/renderer/src/StepFields.tsx, src/main/agents/protocol.ts, src/shared/ide.ts
  Verify: npx vitest run test/budget.test.ts test/app-agent.test.ts
- [x] Levar os passos ao código exportado
  Files: src/shared/steps.ts, src/shared/project-code.ts, src/shared/automation-code.ts, src/main/support
  Verify: npx vitest run test/automation-code.test.ts test/exported-code.test.ts
