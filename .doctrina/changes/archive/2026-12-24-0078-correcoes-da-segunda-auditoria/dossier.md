# Dossier — 0078-correcoes-da-segunda-auditoria

**Correções da segunda auditoria** · lane product

**Why.** Corrigir o que a segunda auditoria encontrou: interromper com página parada, senhas em JSON na pasta do projeto, junção que perde itens, perfil que apaga ambientes e pontos de design

## What changed

- perfil: Quando um perfil é importado, o sistema deve manter os ambientes deste computador e acrescentar só os que faltam.
- projeto-de-testes: O sistema não deve gravar na pasta do projeto uma senha que esteja em lista, objeto, JSON em texto, XML ou conferência de um passo de API.
- projeto-de-testes: O sistema não deve dar como salva uma mudança que um arquivo danificado do projeto impede de gravar.
- testes: Quando a pessoa interrompe um teste, o sistema deve parar na hora, mesmo com uma página que não responde.
- testes: Quando um teste de um grupo não pode começar, como por falta de um dado, o sistema deve executar os outros e dizer qual não começou e por quê.
- testes: Quando a pessoa sai de um formulário de dado, ambiente ou suíte com mudanças, o sistema deve perguntar antes de perdê-las.

## How it is known to work

- perfil: Os ambientes daqui ficam e recebem só os dados que faltam — `test/profile.test.ts`
- projeto-de-testes: As senhas saem de todos esses formatos, e o passo roda igual — `test/project-files.test.ts`
- projeto-de-testes: Com o arquivo de dados danificado, salvar um dado avisa — `test/project-files.test.ts`
- testes: Interromper encerra a execução com uma página parada — `test/e2e-forms.test.ts`
- testes: Um teste sem o dado preenchido não para o grupo — `test/batch.test.ts`
- testes: Os formulários perguntam antes de sair, e deixar de ser senha pede o valor de novo — `test/e2e-forms.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Senhas, projeto e junção | `npx vitest run test/data.test.ts test/project-files.test.ts test/git-joining.test.ts` | 1 |
| 2. Execução, perfil e exportação | `npx vitest run test/batch.test.ts test/profile.test.ts test/trackers.test.ts test/schedule.test.ts` | 1 |
| 3. Telas e temas | `npm run build && xvfb-run -a npx vitest run test/e2e-forms.test.ts test/e2e-themes.test.ts test/themes.test.ts` | 1 |

## Scope

- src/shared/data.ts
- src/shared/project.ts
- src/shared/suites.ts
- src/main/project-files.ts
- src/main/versions.ts
- src/main/versions-merge.ts
- test/data.test.ts
- test/project-files.test.ts
- test/git-joining.test.ts
- src/main/automation.ts
- src/main/driver.ts
- src/main/index.ts
- src/main/profile.ts
- src/main/trackers.ts
- src/main/browsers/port.ts
- src/main/browsers/embedded.ts
- src/shared/schedule.ts
- src/shared/screens.ts
- test/batch.test.ts
- test/profile.test.ts
- test/trackers.test.ts
- test/schedule.test.ts
- src/renderer/src/ThemeSettings.tsx
- src/renderer/src/TestsPage.tsx
- src/renderer/src/DataPage.tsx
- src/renderer/src/SuitesPage.tsx
- src/renderer/src/BugsPage.tsx
- src/renderer/src/TestDetail.tsx
- src/renderer/src/App.tsx
- src/renderer/src/theme.ts
- src/renderer/src/unsaved.ts
- src/renderer/src/styles/telas.css
- src/renderer/src/styles/base.css
- src/shared/themes.ts
- README.md
- test/e2e-forms.test.ts
- test/e2e-themes.test.ts
- test/themes.test.ts
- test/e2e-tests-list.test.ts — added: o texto do resumo do grupo mudou para o singular
- test/e2e-examples.test.ts — added: o texto do resumo do grupo mudou para o singular
- test/e2e-tests.test.ts — added: o texto do resumo do grupo mudou para o singular

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
