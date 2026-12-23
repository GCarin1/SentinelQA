# Tasks — Change 0066-reinstalar-terminal-logo-depois

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0066-reinstalar-terminal-logo-depois` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Aplicativo abre sem o auxiliar do Android e pede para reinstalar
  Files: src/main/installed.ts, src/main/index.ts, src/main/android/index.ts, test/installed.test.ts
  Verify: npx vitest run test/installed.test.ts
- [x] Instalador do terminal espera a desinstalação e confere os arquivos
  Files: scripts/install.ps1, scripts/check-terminal.ps1
  Verify: npx vitest run test/release.test.ts
