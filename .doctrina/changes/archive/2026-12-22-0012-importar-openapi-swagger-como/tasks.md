# Tasks — Change 0012-importar-openapi-swagger-como

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0012-importar-openapi-swagger-como` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Resumo do contrato
  Files: src/shared/openapi.ts, package.json, package-lock.json
  Verify: npx vitest run test/openapi.test.ts
- [x] Importação na página Conhecimento
  Files: src/main/index.ts, src/renderer/src/**, test/**, README.md
  Verify: npm run build
