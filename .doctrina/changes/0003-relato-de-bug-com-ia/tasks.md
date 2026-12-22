# Tasks — Change 0003-relato-de-bug-com-ia

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0003-relato-de-bug-com-ia` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Relato, armazenamento e mascaramento
  Files: src/main/store.ts, src/shared/**, test/report.test.ts, test/fixtures.ts, test/e2e.test.ts
  Verify: npx vitest run test/report.test.ts
- [ ] Conectores Claude e Cursor
  Files: src/main/agents/**, test/connectors.test.ts
  Verify: npx vitest run test/connectors.test.ts
- [ ] Exportação em Markdown
  Files: src/main/exporter.ts, test/report.test.ts
  Verify: npx vitest run test/report.test.ts
