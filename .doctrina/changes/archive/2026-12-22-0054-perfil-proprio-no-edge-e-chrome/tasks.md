# Tasks — Change 0054-perfil-proprio-no-edge-e-chrome

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0054-perfil-proprio-no-edge-e-chrome` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Perfil próprio, uso exclusivo e opções na interface
  Files: src/main/browsers/profiles.ts, src/main/browsers/external.ts, src/renderer/src/ProfileOption.tsx, test/e2e-profile-login.test.ts
  Verify: xvfb-run -a npx vitest run test/e2e-profile-login.test.ts
