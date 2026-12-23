# Tasks — Change 0056-gravar-reexecutar-testes-aplicativo

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0056-gravar-reexecutar-testes-aplicativo` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Passos e localizadores de aplicativo
  Files: src/shared/steps.ts, src/shared/locators.ts, src/shared/android.ts, src/shared/editing.ts
  Verify: npx vitest run test/app-steps.test.ts
- [x] Motor no celular, reserva do aparelho e execução em grupo
  Files: src/main/android/driver.ts, src/main/android/port.ts, src/main/automation.ts
  Verify: npx vitest run test/android-driver.test.ts
- [x] Gravação e telas
  Files: src/main/android/capture.ts, src/main/recorder.ts, src/renderer/src/AppPage.tsx
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-android-tests.test.ts
