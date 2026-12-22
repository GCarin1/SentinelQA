# Tasks — Change 0055-aplicativo-android-aparelho-inspecao-e-mapa

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0055-aplicativo-android-aparelho-inspecao-e-mapa` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Conexão, espelho, inspeção e mapa
  Files: src/main/android/index.ts, src/main/android/adb.ts, src/main/android/helper.ts, src/main/android/apk.ts, src/shared/android.ts
  Verify: npx vitest run test/android.test.ts
- [x] Página Aplicativo
  Files: src/renderer/src/AppPage.tsx, src/renderer/src/DeviceMirror.tsx, src/renderer/src/MapPanel.tsx, test/e2e-android.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-android.test.ts
