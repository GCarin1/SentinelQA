# Tasks — Change 0041-versionamento-e-linhagem

<!--
Each task is a single checkable item. Keep tasks small (under a few hours
of work). The change is done when every box is checked and
`doctrina close 0041-versionamento-e-linhagem` succeeds — the close applies the deltas,
archives the change and updates the index, so those are not boxes here.
-->

- [ ] Leitura do repositório: estado, branches, origem, histórico de cada item e mudanças em linguagem de QA
  Files: src/main/**, src/shared/**, src/preload/index.ts, test/**
  Verify: npx vitest run test/git-read.test.ts test/changes-text.test.ts
- [ ] Ações com segurança: salvar versão, enviar, receber, branches, conflito e verificação de segredos
  Files: src/main/**, src/shared/**, src/preload/index.ts, test/**
  Verify: npx vitest run test/git-write.test.ts
- [ ] Interface de versionamento, linhagem das branches e do teste, instalação do Git e README
  Files: src/renderer/src/**, src/main/**, src/shared/**, src/preload/index.ts, test/**, README.md
  Verify: xvfb-run -a npx vitest run test/e2e-versions.test.ts test/e2e-lineage.test.ts
