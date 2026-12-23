# Tasks — Change 0069-acessibilidade-no-aplicativo-android

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0069-acessibilidade-no-aplicativo-android` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Verificar a tela aberta do aplicativo, mostrar o elemento e relatar o bug
  Files: src/shared/app-accessibility.ts, src/main/android/index.ts, src/main/index.ts, src/renderer/src/AppAccessibility.tsx, src/renderer/src/AccessibilityPanel.tsx, src/renderer/src/AppPage.tsx, README.md, test/app-accessibility.test.ts, test/e2e-app-accessibility.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/app-accessibility.test.ts test/e2e-app-accessibility.test.ts
