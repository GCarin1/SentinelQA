# Tasks — Change 0033-status-do-bug-e-reteste

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0033-status-do-bug-e-reteste` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Status no banco, no Markdown e no perfil, com bugs antigos como abertos
  Files: src/shared/types.ts, src/shared/markdown.ts, src/main/store.ts, src/main/profile.ts, test/**
  Verify: npx vitest run test/bug-status.test.ts test/profile.test.ts test/report.test.ts
- [x] Filtro, troca de status e Retestar na página Bugs, prova no aplicativo e README
  Files: src/renderer/src/**, src/main/index.ts, src/preload/index.ts, src/shared/types.ts, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-bug-status.test.ts
