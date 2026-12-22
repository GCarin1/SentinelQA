# Tasks — Change 0039-construcao-de-testes-sem-codigo

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0039-construcao-de-testes-sem-codigo` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Localizadores por papel, rótulo e texto na gravação, na execução e no código
  Files: src/main/**, src/shared/**, src/preload/index.ts, test/**
  Verify: npx vitest run test/locators.test.ts test/data.test.ts test/methods.test.ts
- [ ] Telas e elementos guardados, usados pelos testes e propostos a partir dos testes salvos
  Files: src/main/**, src/shared/**, src/preload/index.ts, test/**
  Verify: npx vitest run test/screens.test.ts test/profile.test.ts
- [ ] Construtor em blocos, tela de Telas e elementos, fluxos e suítes na interface, e README
  Files: src/renderer/src/**, src/main/**, src/shared/**, src/preload/index.ts, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-builder.test.ts test/e2e-tests.test.ts test/e2e-qa.test.ts
