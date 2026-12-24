# Tasks — Change 0078-correcoes-da-segunda-auditoria

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0078-correcoes-da-segunda-auditoria` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Senhas, projeto e junção
  Files: src/shared/data.ts, src/shared/project.ts, src/shared/suites.ts, src/main/project-files.ts, src/main/versions.ts, src/main/versions-merge.ts, test/data.test.ts, test/project-files.test.ts, test/git-joining.test.ts
  Verify: npx vitest run test/data.test.ts test/project-files.test.ts test/git-joining.test.ts
- [ ] Execução, perfil e exportação
  Files: src/main/automation.ts, src/main/driver.ts, src/main/index.ts, src/main/profile.ts, src/main/trackers.ts, src/main/browsers/port.ts, src/main/browsers/embedded.ts, src/shared/schedule.ts, src/shared/screens.ts, test/batch.test.ts, test/profile.test.ts, test/trackers.test.ts, test/schedule.test.ts
  Verify: npx vitest run test/batch.test.ts test/profile.test.ts test/trackers.test.ts test/schedule.test.ts
- [ ] Telas e temas
  Files: src/renderer/src/ThemeSettings.tsx, src/renderer/src/TestsPage.tsx, src/renderer/src/DataPage.tsx, src/renderer/src/SuitesPage.tsx, src/renderer/src/BugsPage.tsx, src/renderer/src/TestDetail.tsx, src/renderer/src/App.tsx, src/renderer/src/theme.ts, src/renderer/src/unsaved.ts, src/renderer/src/styles/telas.css, src/renderer/src/styles/base.css, src/shared/themes.ts, README.md, test/e2e-forms.test.ts, test/e2e-themes.test.ts, test/themes.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-forms.test.ts test/e2e-themes.test.ts test/themes.test.ts
