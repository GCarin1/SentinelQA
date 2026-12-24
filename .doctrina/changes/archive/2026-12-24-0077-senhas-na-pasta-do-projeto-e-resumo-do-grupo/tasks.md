# Tasks — Change 0077-senhas-na-pasta-do-projeto-e-resumo-do-grupo

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0077-senhas-na-pasta-do-projeto-e-resumo-do-grupo` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Senhas no corpo de um passo de API
  Files: src/shared/data.ts, src/shared/project.ts, test/project-files.test.ts
  Verify: npx vitest run test/project-files.test.ts test/data.test.ts
- [x] Resultado do grupo na página Testes
  Files: src/renderer/src/TestsPage.tsx, src/renderer/src/App.tsx, test/e2e-tests-list.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-tests-list.test.ts
