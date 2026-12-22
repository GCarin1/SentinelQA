# Dossier — 0011-levar-login-navegador-embutido

**Levar o login do navegador embutido para os navegadores externos** · lane product

**Why.** Levar o login do navegador embutido para os navegadores externos

## What changed

- navegador: Quando o usuário pede para usar o login do navegador embutido, o sistema deve abrir o navegador externo com os cookies dele e o armazenamento local da página aberta.
- navegador: O sistema não deve levar o login a outro navegador sem o pedido do usuário, nem gravá-lo em arquivo ou enviá-lo à IA.

## How it is known to work

- navegador: O mesmo teste falha no Chrome com sessão limpa e passa quando o login é levado — `test/e2e-record.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Leitura do login e abertura do navegador externo com ele | `npx vitest run test/login.test.ts` | 1 |
| 2. Opções na interface e prova no aplicativo | `npm run build` | 1 |

## Scope

- src/main/**
- src/shared/**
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
