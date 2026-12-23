# Tasks — Change 0073-arrastar-passos-com-animacao

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0073-arrastar-passos-com-animacao` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Arrasto com ponteiro e teclado, e animação das mudanças da lista
  Files: src/renderer/src/reorder.ts, src/renderer/src/TestBuilder.tsx, src/renderer/src/StepEditor.tsx, src/renderer/src/styles/telas.css, test/e2e-step-drag.test.ts
  Verify: npm run build && xvfb-run -a npx vitest run test/e2e-step-drag.test.ts
