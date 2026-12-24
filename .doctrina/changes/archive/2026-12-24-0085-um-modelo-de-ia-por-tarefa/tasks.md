# Tasks — Change 0085-um-modelo-de-ia-por-tarefa

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0085-um-modelo-de-ia-por-tarefa` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Escolha por tarefa, com conferência no processo principal
  Files: src/shared/preferences.ts, src/shared/types.ts, src/shared/task-models.ts, src/main/index.ts, src/main/automation.ts, src/main/profile.ts, test/task-models.test.ts
  Verify: npx vitest run test/task-models.test.ts
- [x] Listas nas configurações e uso nas telas
  Files: src/renderer/src/settings/TaskModelsBlock.tsx, src/renderer/src/SettingsPage.tsx, src/renderer/src/AiSelect.tsx, src/renderer/src/AgentPanel.tsx, src/renderer/src/BugForm.tsx, src/renderer/src/ReportPanel.tsx, src/renderer/src/TestDetail.tsx, src/renderer/src/styles/telas.css, README.md, test/e2e-task-models.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-task-models.test.ts
