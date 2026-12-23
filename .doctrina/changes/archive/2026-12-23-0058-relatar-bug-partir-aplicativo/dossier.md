# Dossier — 0058-relatar-bug-partir-aplicativo

**Relatar bug a partir do aplicativo Android** · lane product

**Why.** Relatar bug a partir do aplicativo Android

## What changed

- aplicativo-android: Quando o aplicativo em uso fecha por um erro enquanto a página está aberta, o sistema deve avisar e oferecer o relato com a última tela dele.
- aplicativo-android: O sistema não deve gravar em disco a última tela do aplicativo antes de a pessoa salvar um bug.
- captura-de-bugs: Quando o usuário relata um bug da tela do aplicativo Android, o sistema deve preencher o relato com a captura, o aplicativo, a versão, a tela, o aparelho e a versão do Android.
- captura-de-bugs: Quando o usuário relata um bug a partir de um elemento inspecionado, o sistema deve usar a imagem parada da inspeção e incluir a imagem do elemento, o localizador, a posição e o tamanho.
- captura-de-bugs: Quando o aplicativo em teste fechou por um erro, o sistema deve incluir no relato o registro desse fechamento.
- captura-de-bugs: Quando o agente relata um defeito em um aplicativo, o sistema deve criar o bug com a tela, os dados do aparelho e os passos do cenário até ali.
- captura-de-bugs: O sistema não deve guardar no bug a tela, os elementos ou o registro de outro aplicativo do celular.
- captura-de-bugs: O sistema não deve incluir nos passos nem nos dados técnicos do relato o que foi digitado em um campo de senha do aplicativo.
- captura-de-bugs: O sistema não deve enviar à IA a captura da tela do celular.

## How it is known to work

- aplicativo-android: O fechamento por erro aparece na página, e o relato aberto por ele traz a última tela e o registro — `test/e2e-app-bug.test.ts`
- captura-de-bugs: O relato da tela e o do elemento inspecionado abrem com captura, aplicativo, versão, tela, aparelho e localizador, e só a confirmação salva o bug — `test/e2e-app-bug.test.ts`
- captura-de-bugs: A captura do bug tem a resolução do celular, e a do elemento tem o tamanho dele — `test/e2e-app-bug.test.ts`
- captura-de-bugs: Com outro aplicativo na frente, o relato sai sem imagem e sem elementos, com o motivo — `test/app-bug.test.ts`
- captura-de-bugs: Uma tela protegida contra captura gera o relato sem imagem, com o motivo — `test/e2e-app-bug.test.ts`
- captura-de-bugs: O registro do fechamento traz só o aplicativo em teste e cabe no limite de tamanho — `test/app-bug.test.ts`
- captura-de-bugs: Com o mascaramento ativo, nenhum segredo dos passos, do elemento ou do registro aparece na exportação, no pedido à IA nem no perfil — `test/app-bug.test.ts`
- captura-de-bugs: Um teste de aplicativo que falhou abre o relato com a tela, os passos e o aparelho, sem a senha usada — `test/e2e-app-bug.test.ts`
- captura-de-bugs: A área coberta na captura do celular sai opaca no arquivo salvo e na exportação — `test/e2e-app-bug.test.ts`
- captura-de-bugs: O reteste abre o aplicativo sem limpar os dados e avisa quando a versão mudou — `test/e2e-app-bug.test.ts`
- captura-de-bugs: Bugs de navegador continuam com o mesmo texto na exportação e no pedido à IA — `test/app-bug.test.ts`
- modo-agente: O agente usa o aplicativo no celular, cria o bug do defeito e salva um teste que passa sem chamar a IA — `test/e2e-android-agent.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Evidência de aplicativo: dados, texto, mascaramento, passos e registro do fechamento | `npx vitest run test/app-bug.test.ts test/report.test.ts test/test-bug.test.ts test/bug-list.test.ts` | 1 |
| 2. Captura no celular, última tela, aviso de fechamento e bug criado pelo agente | `npm run build && xvfb-run -a npx vitest run test/e2e-android-agent.test.ts` | 1 |
| 3. Telas de relato, detalhe do bug, reteste no aplicativo e README | `npm run build && xvfb-run -a npx vitest run test/e2e-app-bug.test.ts test/e2e-android-tests.test.ts` | 1 |
| 4. Revisão adversarial de privacidade por outro modelo, com os achados resolvidos em findings.md | `npx vitest run test/app-bug.test.ts` | 2 |

## Scope

- src/shared/types.ts
- src/shared/markdown.ts
- src/shared/mask.ts
- src/shared/bug-list.ts
- src/shared/bug-groups.ts
- src/shared/test-bug.ts
- src/shared/app-bug.ts
- src/shared/android.ts
- test/app-bug.test.ts
- src/main/android/**
- src/main/automation.ts
- src/main/index.ts
- src/preload/index.ts
- test/fake-android.ts
- test/e2e-android-agent.test.ts
- src/renderer/src/**
- test/e2e-app-bug.test.ts
- test/e2e-android-tests.test.ts
- README.md
- .doctrina/changes/0058-relatar-bug-partir-aplicativo/findings.md
- src/**
- test/**

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-23 (Risk: high) — captura-de-bugs

## Cost

- not measured
