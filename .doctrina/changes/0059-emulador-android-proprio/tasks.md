# Tasks — Change 0059-emulador-android-proprio

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0059-emulador-android-proprio` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Baixar, conferir, extrair, retomar e remover o emulador
  Files: src/main/android/package.ts, src/main/android/emulator.ts, test/emulator.test.ts
  Verify: npx vitest run test/emulator.test.ts
- [ ] Ligar, usar e desligar na página Aplicativo, com a orientação da virtualização e o README
  Files: src/main/android/**, src/main/index.ts, src/preload/index.ts, src/shared/**, src/renderer/src/**, test/**, README.md
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-emulator.test.ts test/e2e-android.test.ts
