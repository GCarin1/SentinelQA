# Tasks — Change 0101-busca-geral-atalho-teste

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0101-busca-geral-atalho-teste` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Ordenar o que foi achado, por tipo e com o número exato em primeiro
  Files: src/shared/search.ts, src/shared/shortcuts.ts, test/search.test.ts, test/shortcuts.test.ts
  Verify: npx vitest run test/search.test.ts test/shortcuts.test.ts
- [x] Mostrar a janela de busca e abrir cada tipo de item
  Files: src/renderer/src/SearchPanel.tsx, src/renderer/src/App.tsx, src/renderer/src/SettingsPage.tsx, src/renderer/src/ManualPage.tsx, src/renderer/src/styles/telas.css, test/e2e-search.test.ts
  Verify: npm run typecheck
