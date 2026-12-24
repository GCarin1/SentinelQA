# Dossier — 0075-refinamento-de-design-da-auditoria

**Refinamento de design da auditoria** · lane product

**Why.** Refinar o design a partir da auditoria

## What changed

- navegador: Quando a página não abre, o sistema deve mostrar o motivo em português no lugar do site, com a opção de tentar de novo.
- testes: Enquanto a janela está no menor tamanho, a lista de testes deve mostrar o nome de cada teste em até duas linhas e manter a ação principal à vista.
- testes: Quando a pessoa usa Ctrl+F, o sistema deve levar o foco à busca da página.

## How it is known to work

- navegador: Uma página que não abre mostra o motivo e volta ao site quando ele responde — `test/e2e-audit.test.ts`
- testes: Na janela de 1024 x 640, nada passa da largura, e o nome do teste e a ação principal estão à vista — `test/e2e-audit.test.ts`
- testes: Ctrl+F foca a busca, e excluir um teste confirma e leva o foco ao vizinho — `test/e2e-audit.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Lista de testes, painel de registros, agente e erro de página | `npm run build && xvfb-run -a npx vitest run test/e2e-audit.test.ts` | 1 |
| 2. Avisos, atalho de busca, fluxos, versões, configurações e cobertura | `npm run build && xvfb-run -a npx vitest run test/e2e-qa.test.ts test/e2e-audit.test.ts` | 1 |

## Scope

- src/renderer/src/TestsPage.tsx
- src/renderer/src/LogsPanel.tsx
- src/renderer/src/AgentPanel.tsx
- src/renderer/src/BrowserPage.tsx
- src/main/browsers/embedded.ts
- src/renderer/src/styles/telas.css
- test/e2e-audit.test.ts
- src/renderer/src/App.tsx
- src/renderer/src/TestDetail.tsx
- src/renderer/src/FlowsPage.tsx
- src/renderer/src/ChangesView.tsx
- src/renderer/src/SettingsPage.tsx
- src/renderer/src/CoveragePage.tsx
- src/renderer/src/BugsPage.tsx
- src/renderer/src/ObservabilityPage.tsx
- src/renderer/src/VersionsPage.tsx
- src/renderer/src/TestBuilder.tsx
- test/e2e-qa.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
