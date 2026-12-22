# Tasks — Change 0006-conexao-por-api-e-modelo-local

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0006-conexao-por-api-e-modelo-local` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Cofre de chaves
  Files: src/main/vault.ts, src/main/http.ts, src/main/index.ts, src/main/profile.ts, test/api-connectors.test.ts, test/profile.test.ts
  Verify: npx vitest run test/api-connectors.test.ts test/profile.test.ts
- [ ] Conectores por API e modelo local
  Files: src/main/agents/**, src/shared/types.ts, test/api-connectors.test.ts
  Verify: npx vitest run test/api-connectors.test.ts test/connectors.test.ts
- [ ] Configurações com chave, endereço e modelo
  Files: src/renderer/src/**, test/e2e-ide.test.ts, test/system.ts, README.md
  Verify: npm run build
