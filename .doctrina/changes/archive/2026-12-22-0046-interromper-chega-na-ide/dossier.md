# Dossier — 0046-interromper-chega-na-ide

**Interromper chega na IDE** · lane product

**Why.** Interromper um agente ou cancelar um pedido no aplicativo encerra a escuta da IDE que respondia por ele

## What changed

- ponte-ide: Quando o usuário interrompe um agente ou cancela um pedido respondido por uma IDE, o sistema deve encerrar a escuta dela, a menos que outro agente ou pedido ainda dependa da mesma IDE.

## How it is known to work

- ponte-ide: Interromper encerra na hora a escuta parada e, se a IDE ainda pensava, a encerra quando ela responde — `test/ide-connector.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Fim da escuta ao interromper ou cancelar, e README | `xvfb-run -a npx vitest run test/ide-connector.test.ts test/e2e-ide.test.ts` | 1 |

## Scope

- src/main/**
- test/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
