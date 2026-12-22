# Tasks — Change 0035-bugs-aviso-novos-barra

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0035-bugs-aviso-novos-barra` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Origem, visto e exclusão em grupo no banco, com bugs antigos como vistos
  Files: src/shared/**, src/main/**, src/preload/index.ts, test/**
  Verify: npx vitest run test/bug-groups.test.ts test/profile.test.ts test/report.test.ts
- [ ] Número na barra lateral, grupos, seleção, salvar só com mudança e escolha da IA
  Files: src/renderer/src/**, src/main/index.ts, src/shared/**, test/**
  Verify: xvfb-run -a npx vitest run test/e2e-bugs.test.ts
- [ ] Menu do botão direito, imagem só do elemento, APIs acionadas e README
  Files: src/main/**, src/renderer/src/**, src/preload/index.ts, src/shared/**, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-element-menu.test.ts
