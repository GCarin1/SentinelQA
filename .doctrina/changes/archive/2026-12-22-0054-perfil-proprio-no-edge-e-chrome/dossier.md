# Dossier — 0054-perfil-proprio-no-edge-e-chrome

**Perfil próprio no Edge e Chrome** · lane product

**Why.** Quando a pessoa pede, o SentinelQA usa um perfil próprio no Edge ou Chrome instalado e guarda o login entre execuções

## What changed

- navegador: Quando a pessoa escolhe o perfil do SentinelQA no Chrome ou no Edge instalado, o sistema deve manter o login entre execuções em uma pasta própria, separada do perfil do dia a dia.
- navegador: Quando a pessoa apaga o perfil do SentinelQA, o sistema deve remover os logins guardados nele.
- navegador: Enquanto o perfil estiver aberto, o sistema deve recusar outro uso dele e dizer o que fazer.
- navegador: O sistema não deve incluir o perfil do SentinelQA na exportação nem usá-lo em um teste de sessão limpa.

## How it is known to work

- navegador: A pessoa entra uma vez e os testes e agentes seguintes começam dentro do sistema, mesmo com cookie sem validade — `test/e2e-profile-login.test.ts`
- navegador: Um teste de sessão limpa não usa o perfil, e apagá-lo tira o login — `test/e2e-profile-login.test.ts`
- navegador: O aplicativo fecha sem esperar a janela do perfil — `test/e2e-profile-login.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Perfil próprio, uso exclusivo e opções na interface | `xvfb-run -a npx vitest run test/e2e-profile-login.test.ts` | 1 |

## Scope

- src/main/browsers/profiles.ts
- src/main/browsers/external.ts
- src/renderer/src/ProfileOption.tsx
- test/e2e-profile-login.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
