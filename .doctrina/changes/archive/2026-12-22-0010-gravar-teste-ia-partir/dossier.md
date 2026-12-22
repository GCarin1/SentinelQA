# Dossier — 0010-gravar-teste-ia-partir

**Gravar um teste sem IA a partir do uso do navegador embutido** · lane product

**Why.** Gravar um teste sem IA a partir do uso do navegador embutido

## What changed

- testes: Quando o usuário grava um teste, o sistema deve transformar as ações dele no navegador embutido em passos, sem chamar um modelo.
- testes: Quando uma ação não pode ser gravada, o sistema deve avisar o usuário durante a gravação.
- testes: O sistema não deve expor a gravação ao site testado nem mostrar no Gherkin a senha digitada.

## How it is known to work

- testes: Um login feito à mão vira um teste em Gherkin que, reexecutado, envia os mesmos dados — `test/e2e-record.test.ts`
- testes: Um clique dentro de iframe mostra o aviso de que não foi gravado — `test/e2e-record.test.ts`
- testes: A página testada não encontra nenhum sinal da gravação no próprio contexto — `test/e2e-record.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Captura na página e conversão em passos | `npx vitest run test/recording.test.ts` | 1 |
| 2. Painel de gravação e prova no aplicativo | `npm run build` | 1 |

## Scope

- src/main/**
- src/shared/**
- src/preload/index.ts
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
