# Dossier — 0025-saude-dos-testes

**Saúde dos testes** · lane product

**Why.** Mostrar os testes que mais falham, os instáveis e os lentos

## What changed

- observabilidade: O sistema deve mostrar, por teste salvo e no período, falhas, taxa de falha, duração média e se é instável.

## How it is known to work

- observabilidade: Os testes aparecem da maior para a menor taxa de falha, e os instáveis são apontados — `test/metrics.test.ts`
- observabilidade: Escolher um teste na lista abre esse teste — `test/e2e-examples.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Números por teste e tela | `npx vitest run test/metrics.test.ts` | 1 |

## Scope

- src/shared/metrics.ts
- src/main/index.ts
- src/renderer/src/**
- test/metrics.test.ts
- test/e2e-examples.test.ts
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
