# Tasks — Change 0076-temas-de-cores-e-tema-proprio-por-css

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0076-temas-de-cores-e-tema-proprio-por-css` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Temas prontos e cores em variáveis
  Files: src/shared/themes.ts, src/shared/types.ts, src/renderer/src/theme.ts, src/renderer/src/main.tsx, src/renderer/src/App.tsx, src/renderer/src/styles/base.css, src/renderer/src/styles/componentes.css, src/renderer/src/styles/telas.css, src/main/index.ts, test/themes.test.ts
  Verify: npx vitest run test/themes.test.ts
- [ ] Página Aparência, tema próprio e perfil
  Files: src/renderer/src/ThemeSettings.tsx, src/renderer/src/SettingsPage.tsx, src/renderer/src/unsaved.ts, src/main/profile.ts, README.md, test/e2e-themes.test.ts, test/profile.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-themes.test.ts test/profile.test.ts
