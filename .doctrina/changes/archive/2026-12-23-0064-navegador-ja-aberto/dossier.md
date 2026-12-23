# Dossier — 0064-navegador-ja-aberto

**Navegador já aberto** · lane product

**Why.** Usar o Edge ou o Chrome que a pessoa já tem aberto, com o login dela, no agente, na execução e na gravação de testes

## What changed

- navegador: Quando a pessoa escolhe o Edge ou o Chrome já aberto e o acesso está desligado nele, o sistema deve mostrar como ligá-lo, sem ligá-lo sozinho.
- navegador: Quando o navegador aberto autoriza a ligação, o agente, a execução e a gravação de testes devem usar abas novas, com a sessão que a pessoa já tem nele.
- navegador: Quando a pessoa desliga a ligação ou fecha o SentinelQA, o sistema deve fechar as abas que abriu e manter o navegador e as outras abas como estavam.
- navegador: Enquanto o sistema está ligado ao navegador aberto, a interface deve mostrar isso com a opção de desligar.
- navegador: O sistema não deve ler, mudar nem fechar uma aba que não abriu.
- navegador: O sistema não deve contornar uma política da empresa que impede a ligação; deve explicar o motivo.
- navegador: O sistema não deve oferecer o navegador aberto a um teste que exige começar sem login.

## How it is known to work

- navegador: Sem a autorização da pessoa, nada é executado e a tela explica o que falta — `test/e2e-open-browser.test.ts`
- navegador: O teste roda em uma aba nova com a sessão existente, e as outras abas continuam iguais — `test/open-browser.test.ts`
- navegador: Desligar fecha só as abas do SentinelQA, e o navegador continua aberto — `test/open-browser.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Ligação, autorização e abas próprias | `npx vitest run test/open-browser.test.ts` | 2 |
| 2. Escolha, passo a passo, aviso e desligar na tela | `xvfb-run -a npx vitest run test/e2e-open-browser.test.ts` | 1 |

## Scope

- src/main/browsers/**
- src/shared/**
- test/**
- src/renderer/src/**
- src/main/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
