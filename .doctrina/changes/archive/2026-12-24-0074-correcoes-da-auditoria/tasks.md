# Tasks — Change 0074-correcoes-da-auditoria

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0074-correcoes-da-auditoria` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Fechamento com edição aberta, clique repetido e codificação dos textos
  Files: src/renderer/src/unsaved.ts, src/preload/index.ts, src/shared/types.ts, src/main/index.ts, src/main/text.ts, src/renderer/src/KnowledgePage.tsx, test/e2e-audit.test.ts, test/text.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-audit.test.ts test/text.test.ts
- [x] Depuração que ainda abre e registro do celular
  Files: src/main/automation.ts, src/renderer/src/debugging.ts, src/main/android/tags.ts, src/main/android/index.ts, test/e2e-android-tests.test.ts, test/e2e-tags.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-android-tests.test.ts test/e2e-tags.test.ts
- [x] Senhas em passo de API, acessibilidade do aplicativo e motivos da captura
  Files: src/shared/data.ts, src/shared/app-accessibility.ts, src/main/android/proxy.ts, test/data.test.ts, test/app-accessibility.test.ts, test/app-proxy.test.ts
  Verify: npx vitest run test/data.test.ts test/app-accessibility.test.ts test/app-proxy.test.ts
