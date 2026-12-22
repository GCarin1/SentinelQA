# Dossier — 0012-importar-openapi-swagger-como

**Importar OpenAPI e Swagger como especificação resumida** · lane product

**Why.** Importar OpenAPI e Swagger como especificação resumida

## What changed

- base-de-conhecimento: Quando o usuário importa um contrato OpenAPI 3 ou Swagger 2, o sistema deve guardar um resumo por operação com parâmetros, corpo, limites, respostas e autenticação.

## How it is known to work

- base-de-conhecimento: Um contrato em YAML e o mesmo em JSON geram o mesmo resumo, com campos obrigatórios e limites — `test/openapi.test.ts`
- base-de-conhecimento: De um contrato com centenas de operações, a IA recebe a que o pedido menciona — `test/openapi.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Resumo do contrato | `npx vitest run test/openapi.test.ts` | 1 |
| 2. Importação na página Conhecimento | `npm run build` | 1 |

## Scope

- src/shared/openapi.ts
- package.json
- package-lock.json
- src/main/index.ts
- src/renderer/src/**
- test/**
- README.md
- package-lock.json — added: Beta 5, entregue em conjunto
- package.json — added: Beta 5, entregue em conjunto
- src/main/automation.ts — added: Beta 5, entregue em conjunto
- src/main/browsers/embedded.ts — added: Beta 5, entregue em conjunto
- src/main/browsers/external.ts — added: Beta 5, entregue em conjunto
- src/main/driver-scripts.ts — added: Beta 5, entregue em conjunto
- src/main/ide/tools.ts — added: Beta 5, entregue em conjunto
- src/main/index.ts — added: Beta 5, entregue em conjunto
- src/main/profile.ts — added: Beta 5, entregue em conjunto
- src/preload/index.ts — added: Beta 5, entregue em conjunto
- src/renderer/src/AgentPanel.tsx — added: Beta 5, entregue em conjunto
- src/renderer/src/App.tsx — added: Beta 5, entregue em conjunto
- src/renderer/src/BrowserPage.tsx — added: Beta 5, entregue em conjunto
- src/renderer/src/KnowledgePage.tsx — added: Beta 5, entregue em conjunto
- src/renderer/src/TestsPage.tsx — added: Beta 5, entregue em conjunto
- src/renderer/src/styles.css — added: Beta 5, entregue em conjunto
- src/shared/ide.ts — added: Beta 5, entregue em conjunto
- src/shared/steps.ts — added: Beta 5, entregue em conjunto
- src/shared/types.ts — added: Beta 5, entregue em conjunto
- src/main/browsers/login.ts — added: Beta 5, entregue em conjunto
- src/main/recorder-script.ts — added: Beta 5, entregue em conjunto
- src/main/recorder.ts — added: Beta 5, entregue em conjunto
- src/renderer/src/RecordPanel.tsx — added: Beta 5, entregue em conjunto
- src/shared/openapi.ts — added: Beta 5, entregue em conjunto
- src/shared/recording.ts — added: Beta 5, entregue em conjunto
- test/e2e-record.test.ts — added: Beta 5, entregue em conjunto
- test/login.test.ts — added: Beta 5, entregue em conjunto
- test/openapi.test.ts — added: Beta 5, entregue em conjunto
- test/recording.test.ts — added: Beta 5, entregue em conjunto

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
