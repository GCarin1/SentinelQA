# Dossier — 0077-senhas-na-pasta-do-projeto-e-resumo-do-grupo

**Senhas na pasta do projeto e resumo do grupo** · lane product

**Why.** Senha numérica em JSON e no primeiro campo de um formulário não vai para a pasta do projeto, e o resumo da execução em grupo fica na página Testes

## What changed

- projeto-de-testes: O sistema não deve gravar na pasta do projeto uma senha escrita como número em um JSON ou no primeiro campo de um formulário.
- testes: Quando uma execução em grupo termina, o sistema deve manter o resultado na página Testes até a pessoa fechar, com um atalho para o que falhou.

## How it is known to work

- projeto-de-testes: Essas senhas ficam fora da pasta, e o corpo roda igual ao original — `test/project-files.test.ts`
- testes: O resultado do grupo continua ao trocar de página, filtra o que falhou e pode ser fechado — `test/e2e-tests-list.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Senhas no corpo de um passo de API | `npx vitest run test/project-files.test.ts test/data.test.ts` | 1 |
| 2. Resultado do grupo na página Testes | `npm run build && xvfb-run -a npx vitest run test/e2e-tests-list.test.ts` | 1 |

## Scope

- src/shared/data.ts
- src/shared/project.ts
- test/project-files.test.ts
- src/renderer/src/TestsPage.tsx
- src/renderer/src/App.tsx
- test/e2e-tests-list.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
