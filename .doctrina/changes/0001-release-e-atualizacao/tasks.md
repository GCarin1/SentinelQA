# Tasks — Change 0001-release-e-atualizacao

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0001-release-e-atualizacao` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Versão, notas e SHA256 a partir dos commits
  Files: scripts/release.mjs, test/release.test.ts
  Verify: npx vitest run test/release.test.ts
- [ ] Workflow e instalador
  Files: .github/workflows/release.yml, electron-builder.yml, build/**, package.json, package-lock.json
- [x] Instalar e abrir no Windows antes de publicar
  Files: scripts/check-install.mjs, .github/workflows/release.yml
- [ ] Instalação pelo terminal
  Files: scripts/install.ps1, scripts/check-terminal.ps1, .github/workflows/release.yml, README.md
- [x] Botão de atualização
  Files: src/main/updater.ts, src/renderer/src/App.tsx
  Verify: npm run typecheck
- [ ] Primeira pré-release publicada e instalada no Windows
