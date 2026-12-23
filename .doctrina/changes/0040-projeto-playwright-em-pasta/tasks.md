# Tasks — Change 0040-projeto-playwright-em-pasta

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0040-projeto-playwright-em-pasta` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [x] Formato estruturado, geração do projeto em camadas e senhas trocadas por dados
  Files: src/main/**, src/shared/**, src/preload/index.ts, test/**, package.json, package-lock.json
  Verify: npx vitest run test/project-files.test.ts
- [x] Projeto gerado compila e passa no Playwright Test
  Files: src/shared/**, src/main/**, test/**, package.json, package-lock.json
  Verify: xvfb-run -a npx vitest run test/e2e-project-run.test.ts
- [ ] Projeto como origem dos testes: abrir, salvar, acompanhar a pasta e tratar edição à mão, com a interface e o README
  Files: src/renderer/src/**, src/main/**, src/shared/**, src/preload/index.ts, test/**, README.md, .doctrina/product.md
  Verify: xvfb-run -a npx vitest run test/e2e-project.test.ts test/e2e-organize.test.ts
