# Tasks — Change 0084-modelo-do-relato-e-regras-de-mascaramento

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0084-modelo-do-relato-e-regras-de-mascaramento` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Modelo do relato no formulário, na IA, no agente e na IDE
  Files: src/shared/bug-template.ts, src/shared/preferences.ts, src/shared/types.ts, src/shared/test-bug.ts, src/main/index.ts, src/main/store.ts, src/main/automation.ts, src/main/agents/organize.ts, src/main/ide/tools.ts, src/renderer/src/BugForm.tsx, src/renderer/src/BugDetail.tsx, src/renderer/src/ReportPanel.tsx, src/renderer/src/SettingsPage.tsx, src/renderer/src/unsaved.ts, src/renderer/src/settings/BugTemplateBlock.tsx, src/renderer/src/styles/telas.css, README.md, test/e2e-bug-template.test.ts, test/bug-template.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/bug-template.test.ts test/e2e-bug-template.test.ts
- [ ] Campos próprios, cartão sem espaços e celular no mascaramento, nos dois processos
  Files: src/shared/mask.ts, src/shared/preferences.ts, src/shared/markdown.ts, src/shared/report.ts, src/shared/network.ts, src/main/index.ts, src/main/profile.ts, src/main/automation.ts, src/main/ide/tools.ts, src/renderer/src/App.tsx, src/renderer/src/SettingsPage.tsx, src/renderer/src/unsaved.ts, src/renderer/src/settings/MaskBlock.tsx, README.md, test/mask-fields.test.ts
  Verify: npx vitest run test/mask-fields.test.ts test/report.test.ts
