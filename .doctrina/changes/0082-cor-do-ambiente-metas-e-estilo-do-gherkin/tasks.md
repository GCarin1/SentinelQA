# Tasks — Change 0082-cor-do-ambiente-metas-e-estilo-do-gherkin

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0082-cor-do-ambiente-metas-e-estilo-do-gherkin` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Cor do ambiente, metas e estilo do Gherkin
  Files: README.md, src/main/agents/protocol.ts, src/main/automation.ts, src/main/exporter.ts, src/main/ide/tools.ts, src/main/index.ts, src/main/profile.ts, src/main/project-files.ts, src/main/project.ts, src/main/projects.ts, src/main/recorder.ts, src/main/store.ts, src/main/versions-merge.ts, src/main/versions.ts, src/renderer/src/AgentGrid.tsx, src/renderer/src/App.tsx, src/renderer/src/AppPage.tsx, src/renderer/src/BrowserPage.tsx, src/renderer/src/DataPage.tsx, src/renderer/src/EnvironmentBand.tsx, src/renderer/src/FlowsPage.tsx, src/renderer/src/NewTestFields.tsx, src/renderer/src/ObservabilityPage.tsx, src/renderer/src/RecordPanel.tsx, src/renderer/src/TestBuilder.tsx, src/renderer/src/TestDetail.tsx, src/renderer/src/TestDraftPanel.tsx, src/renderer/src/TestsPage.tsx, src/renderer/src/VersionChoice.tsx, src/renderer/src/building.ts, src/renderer/src/settings/GoalsBlock.tsx, src/renderer/src/settings/StyleBlock.tsx, src/renderer/src/styles/telas.css, src/renderer/src/ui/Gherkin.tsx, src/renderer/src/unsaved.ts, src/shared/changes.ts, src/shared/environments.ts, src/shared/goals.ts, src/shared/project.ts, src/shared/report.ts, src/shared/steps.ts, src/shared/themes.ts, src/shared/types.ts, test/e2e-project-style.test.ts, test/project-style.test.ts, test/themes.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/project-style.test.ts test/e2e-project-style.test.ts
