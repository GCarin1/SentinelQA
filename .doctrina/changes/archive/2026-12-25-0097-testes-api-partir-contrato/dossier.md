# Dossier — 0097-testes-api-partir-contrato

**Criar testes de API a partir do contrato OpenAPI** · lane product

**Why.** Criar testes de API a partir do contrato OpenAPI

## What changed

- testes: Quando a pessoa escolhe um contrato OpenAPI ou Swagger e as operações, o sistema deve criar um teste por caso de sucesso, campo ausente, limite, falta de autorização e item inexistente, com o status declarado no contrato.
- testes: Enquanto o contrato não declara a resposta de um caso, o sistema deve usar o status de costume e dizer em quantos casos isso acontece.
- testes: Se a operação usa um corpo que não é JSON ou uma autenticação não aceita, então o sistema deve deixá-la de fora e mostrar o motivo.

## How it is known to work

- testes: Os casos seguem os limites, a obrigatoriedade e as respostas do contrato — `test/contract.test.ts`
- testes: Os testes criados rodam sem abrir uma página, acham o limite que a API não confere e não se repetem — `test/e2e-contract.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Ler o contrato e montar os casos | `npx vitest run test/contract.test.ts test/openapi.test.ts` | 1 |
| 2. Escolher os casos na tela e criar os testes ligados à cobertura | `npx vitest run test/automation-code.test.ts` | 1 |

## Scope

- src/shared/contract.ts
- src/shared/openapi.ts
- src/shared/editing.ts
- src/renderer/src/ContractDialog.tsx
- src/renderer/src/TestsPage.tsx
- src/main/index.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
