# Tasks — Change 0029-testes-em-paralelo-e-video-da-falha

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0029-testes-em-paralelo-e-video-da-falha` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Execução em grupo com número escolhido, andamento, interrupção e posição das janelas
  Files: src/main/automation.ts, src/main/index.ts, src/preload/index.ts, src/shared/**, src/renderer/src/**, test/batch.test.ts
  Verify: npx vitest run test/batch.test.ts
- [x] Vídeo da falha gravado, guardado e apagado junto com o resultado
  Files: src/main/**, src/preload/index.ts, src/shared/**, src/renderer/**, test/failure-image.test.ts
  Verify: npx vitest run test/failure-image.test.ts
- [x] Prova no aplicativo e README
  Files: test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-video.test.ts
