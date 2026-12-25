# Tasks — Change 0100-testes-manuais-roteiro-sessao

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0100-testes-manuais-roteiro-sessao` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Guardar roteiros, execuções e sessões, com exportação e perfil
  Files: src/shared/manual.ts, src/main/manual.ts, src/main/exporter.ts, src/main/profile.ts
  Verify: npx vitest run test/manual.test.ts
- [x] Mostrar a página e o painel ao lado do site
  Files: src/renderer/src/ManualPage.tsx, src/renderer/src/WorkPanel.tsx, src/renderer/src/BrowserPage.tsx, src/renderer/src/App.tsx
  Verify: npm run typecheck
