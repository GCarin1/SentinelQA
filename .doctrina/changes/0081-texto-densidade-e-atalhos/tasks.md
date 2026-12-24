# Tasks — Change 0081-texto-densidade-e-atalhos

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0081-texto-densidade-e-atalhos` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Tamanho do texto, densidade e atalhos
  Files: README.md, src/main/browsers/embedded.ts, src/main/index.ts, src/preload/index.ts, src/renderer/src/App.tsx, src/renderer/src/BrowserPage.tsx, src/renderer/src/BugDetail.tsx, src/renderer/src/BugsPage.tsx, src/renderer/src/CoveragePage.tsx, src/renderer/src/DebugPanel.tsx, src/renderer/src/ImageEditor.tsx, src/renderer/src/ScreensPage.tsx, src/renderer/src/SettingsPage.tsx, src/renderer/src/ShortcutsPanel.tsx, src/renderer/src/TestBuilder.tsx, src/renderer/src/TestDetail.tsx, src/renderer/src/TestsPage.tsx, src/renderer/src/settings/ShortcutsBlock.tsx, src/renderer/src/settings/TextBlock.tsx, src/renderer/src/shortcuts.ts, src/renderer/src/styles/telas.css, src/renderer/src/ui/Dialog.tsx, src/renderer/src/ui/list.ts, src/shared/preferences.ts, src/shared/shortcuts.ts, src/shared/text-size.ts, src/shared/types.ts, test/e2e-comfort.test.ts, test/shortcuts.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/shortcuts.test.ts test/e2e-comfort.test.ts
