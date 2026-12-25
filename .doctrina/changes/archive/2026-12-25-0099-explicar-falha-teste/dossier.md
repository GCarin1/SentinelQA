# Dossier — 0099-explicar-falha-teste

**Explicar a falha de um teste** · lane product

**Why.** Explicar a falha de um teste

## What changed

- testes: Quando a pessoa pede a explicação de uma falha, o sistema deve mostrar a causa sugerida pela IA, a certeza, o motivo e os sinais, sem executar o teste de novo.
- testes: Quando a pessoa escolhe a causa de uma falha, o sistema deve guardar a escolha com o resultado, até a próxima execução, e mostrar no relatório.
- testes: Se o teste rodou de novo enquanto a IA respondia, então o sistema deve descartar a resposta e avisar.

## How it is known to work

- testes: O pedido leva os fatos sem dados sensíveis, e uma resposta fora do formato é recusada — `test/failure.test.ts`
- testes: A IA sugere, a pessoa decide, e a senha do teste não entra no resultado nem no pedido — `test/e2e-failure-cause.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Guardar as chamadas, os erros e o texto da página na falha, e pedir a causa à IA | `npx vitest run test/failure.test.ts` | 1 |
| 2. Mostrar a sugestão e a decisão da pessoa no teste e no relatório | `npm run typecheck` | 1 |

## Scope

- src/shared/failure.ts
- src/main/agents/failure.ts
- src/main/automation.ts
- src/main/store.ts
- src/renderer/src/FailureCause.tsx
- src/renderer/src/TestDetail.tsx
- src/shared/report.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
