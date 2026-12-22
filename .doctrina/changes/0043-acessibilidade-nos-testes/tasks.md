# Tasks — Change 0043-acessibilidade-nos-testes

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0043-acessibilidade-nos-testes` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Passo de acessibilidade no motor e no projeto exportado, com nível, gravidade e problemas aceitos
  Files: src/main/**, src/shared/**, src/preload/index.ts, test/**, package.json, package-lock.json
  Verify: npx vitest run test/a11y-step.test.ts
- [ ] Escolha do passo no construtor, resultado com problemas que viram bug, totais e README
  Files: src/renderer/src/**, src/main/**, src/shared/**, src/preload/index.ts, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-a11y-step.test.ts test/e2e-quality.test.ts
