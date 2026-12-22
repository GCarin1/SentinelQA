# Tasks — Change 0030-marcar-e-cobrir-a-captura

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0030-marcar-e-cobrir-a-captura` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Desenho das marcas e cobertura sobre a imagem, em tamanho original
  Files: src/shared/marks.ts, src/renderer/src/**, test/marks.test.ts
  Verify: npx vitest run test/marks.test.ts
- [ ] Troca da imagem no rascunho e no bug salvo, aceitando só PNG do mesmo tamanho
  Files: src/main/index.ts, src/main/store.ts, src/preload/index.ts, src/shared/types.ts, test/bug-image.test.ts
  Verify: npx vitest run test/bug-image.test.ts
- [ ] Editor no relato e na página Bugs, prova no aplicativo e README
  Files: src/renderer/src/**, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-marks.test.ts
