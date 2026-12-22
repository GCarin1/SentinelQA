# Tasks — Change 0009-exportar-importar-perfil-credenciais

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0009-exportar-importar-perfil-credenciais` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Formato do perfil, exportação e importação
  Files: src/main/profile.ts, src/main/store.ts, src/main/index.ts, src/shared/** , package.json, package-lock.json
  Verify: npx vitest run test/profile.test.ts
- [x] Botões na interface e prova no aplicativo
  Files: src/preload/index.ts, src/renderer/src/**, test/**, README.md
  Verify: npm run build
