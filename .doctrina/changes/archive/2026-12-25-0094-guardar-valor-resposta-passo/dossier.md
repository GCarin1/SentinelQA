# Dossier — 0094-guardar-valor-resposta-passo

**Guardar um valor da resposta de um passo de API com um nome e usar esse valor como <nome> nos passos seguintes do teste** · lane product

**Why.** Guardar um valor da resposta de um passo de API com um nome e usar esse valor como <nome> nos passos seguintes do teste

## What changed

- testes: Quando um passo de API guarda um campo da resposta com um nome, o sistema deve usar o valor nos passos seguintes do mesmo cenário em que o nome aparece entre < e >.
- testes: O sistema não deve mostrar em mensagens, nem deixar a IA digitar em um campo comum, um valor guardado que tem nome de senha.
- testes: O sistema não deve seguir com um passo que guarda um campo ausente ou vazio, nem aceitar um nome que já é de um dado ou de uma coluna.

## How it is known to work

- testes: O valor guardado entra no endereço, no corpo e nas conferências, e um segredo não aparece no erro — `test/keep-value.test.ts`
- testes: A pessoa guarda um valor no editor, o usa no passo seguinte e vê o motivo quando o campo não existe — `test/e2e-api.test.ts`
- testes: O projeto exportado repete a chamada com o valor guardado — `test/e2e-project-run.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Guardar e usar o valor na execução, no agente, na IDE e no editor | `npx vitest run test/keep-value.test.ts test/api-step.test.ts` | 1 |
| 2. Levar o valor guardado ao código exportado nas seis ferramentas | `npx vitest run test/automation-code.test.ts test/exported-code.test.ts` | 1 |

## Scope

- src/main/driver.ts
- src/shared/data.ts
- src/shared/editing.ts
- src/renderer/src/StepFields.tsx
- src/shared/steps.ts
- src/shared/project-code.ts
- src/shared/automation-code.ts
- src/main/support

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
