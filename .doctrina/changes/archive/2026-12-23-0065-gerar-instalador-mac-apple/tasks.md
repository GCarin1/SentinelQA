# Tasks — Change 0065-gerar-instalador-mac-apple

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0065-gerar-instalador-mac-apple` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Gerar, conferir e avisar nas notas
  Files: .github/workflows/release.yml, electron-builder.yml, scripts/check-install.mjs, scripts/release.mjs, README.md, test/release.test.ts
  Verify: npx vitest run test/release.test.ts
