# Tasks — Change 0062-sentinelqa-para-mac

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0062-sentinelqa-para-mac` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Atualização, caminhos e menu do Mac
  Files: src/**, test/mac.test.ts, test/mac-update.test.ts, test/updates.test.ts
  Verify: npx vitest run test/mac.test.ts test/mac-update.test.ts test/updates.test.ts test/updater.test.ts
- [ ] Instaladores, comando do Terminal, workflow e README
  Files: scripts/**, .github/workflows/release.yml, electron-builder.yml, package.json, README.md, test/release.test.ts
  Verify: npx vitest run test/release.test.ts
