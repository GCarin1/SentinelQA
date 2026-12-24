# Tasks — Change 0087-corrigir-pendencias-menores-chave

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0087-corrigir-pendencias-menores-chave` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Senhas, exclusão em grupo e agendamento
  Files: src/main/project-files.ts, src/main/storage.ts, src/shared/storage.ts, src/main/store.ts, src/main/index.ts, src/main/scheduler.ts, src/main/automation.ts, test/storage.test.ts, test/schedule.test.ts
  Verify: npx vitest run test/storage.test.ts test/schedule.test.ts
- [x] Perfil e IDE
  Files: src/shared/mask-fields.ts, src/main/profile.ts, src/shared/types.ts, src/shared/ide.ts, src/main/ide/tools.ts, test/mask-fields.test.ts
  Verify: npx vitest run test/mask-fields.test.ts
- [x] Telas
  Files: src/renderer/src, test/e2e-forms.test.ts, test/e2e-agent-limits.test.ts, test/e2e-project.test.ts, test/e2e-tags.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-forms.test.ts test/e2e-tags.test.ts
