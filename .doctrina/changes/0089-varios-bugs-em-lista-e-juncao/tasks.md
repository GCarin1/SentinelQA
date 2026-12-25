# Tasks — Change 0089-varios-bugs-em-lista-e-juncao

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0089-varios-bugs-em-lista-e-juncao` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Itens adicionais no bug: tipo, coluna nova, juntar e separar em uma transação, com as imagens copiadas antes de apagar os originais
  Files: src/shared/types.ts, src/shared/bug-merge.ts, src/main/store.ts, test/bug-merge.test.ts
  Verify: npx vitest run test/bug-merge.test.ts
- [ ] Lista guardada no computador e criação de vários bugs ou de um só, com o modelo de relato conferido antes de salvar
  Files: src/main/store.ts, src/main/index.ts, src/preload/index.ts, test/bug-merge.test.ts
  Verify: npx vitest run test/bug-merge.test.ts
- [ ] Todos os itens no Markdown, Jira, Businessmap, Obsidian, pedido à IA, mascaramento e perfil
  Files: src/shared/markdown.ts, src/shared/mask.ts, src/main/trackers.ts, src/main/profile.ts, src/main/exporter.ts, test/bug-merge.test.ts
  Verify: npx vitest run test/bug-merge.test.ts test/report.test.ts
- [ ] Marcar vários no Navegador, painel da lista, Adicionar à lista no relato, Juntar em um na página Bugs e Separar no detalhe
  Files: src/main/browsers/embedded.ts, src/renderer/src/BrowserPage.tsx, src/renderer/src/BugCollection.tsx, src/renderer/src/ReportPanel.tsx, src/renderer/src/BugsPage.tsx, src/renderer/src/BugDetail.tsx, test/e2e-bug-collection.test.ts, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-bug-collection.test.ts
- [ ] Aviso de bug parecido ao salvar, com a comparação feita no computador, e a pergunta antes de descartar um relato escrito
  Files: src/shared/bug-similar.ts, src/renderer/src/ReportPanel.tsx, src/renderer/src/BugForm.tsx, test/bug-similar.test.ts, test/e2e-bug-collection.test.ts
  Verify: npx vitest run test/bug-similar.test.ts
