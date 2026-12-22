# Tasks — Change 0053-permissoes-e-login-no-embutido

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0053-permissoes-e-login-no-embutido` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Permissões, certificado e janelas de login
  Files: src/main/browsers/consent.ts, src/main/browsers/embedded.ts, test/e2e-consent.test.ts
  Verify: xvfb-run -a npx vitest run test/e2e-consent.test.ts
