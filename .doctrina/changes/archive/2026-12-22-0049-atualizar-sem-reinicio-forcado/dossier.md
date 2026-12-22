# Dossier — 0049-atualizar-sem-reinicio-forcado

**Atualizar sem reinício forçado** · lane product

**Why.** O botão de atualização mostra uma barra de progresso, baixa sem reiniciar e vira Reiniciar para aplicar

## What changed

- distribuicao: Quando a versão nova está baixando, o sistema deve mostrar o progresso em uma barra no lugar do botão.
- distribuicao: Quando a versão nova termina de baixar, o sistema deve oferecer o botão de reiniciar e aplicá-la quando o usuário o acionar ou fechar o aplicativo.
- distribuicao: O sistema não deve reiniciar para atualizar sem o pedido do usuário nem com um agente ou teste em execução.

## How it is known to work

- distribuicao: O download termina sem reiniciar, e só o segundo acionamento instala — `test/updater.test.ts`
- distribuicao: A faixa mostra a barra e depois o botão de reiniciar — `test/e2e-lessons.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Atualizador e faixa | `xvfb-run -a npx vitest run test/updater.test.ts test/updates.test.ts test/e2e-lessons.test.ts` | 1 |

## Scope

- src/**
- test/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
