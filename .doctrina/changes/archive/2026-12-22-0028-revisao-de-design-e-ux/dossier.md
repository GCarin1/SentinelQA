# Dossier — 0028-revisao-de-design-e-ux

**Revisão de design e UX** · lane product

**Why.** Revisar o design e a experiência de uso de todas as telas: hierarquia, navegação, estados, transições e respostas visuais

## What changed

- navegador: Enquanto nenhum site estiver aberto, o sistema deve exibir a tela inicial com um campo de endereço no lugar do site.
- navegador: Quando o usuário recolhe ou redimensiona o painel de rede e console, o sistema deve ajustar o site ao espaço livre e lembrar a escolha.
- navegador: O sistema não deve exibir um aviso atrás do site aberto.

## How it is known to work

- navegador: Sem site aberto, a camada do site fica oculta e a tela inicial abre o endereço informado — `test/e2e-ui.test.ts`
- navegador: Com o painel aberto, redimensionado ou recolhido, a posição do site coincide com a área reservada a ele — `test/e2e-ui.test.ts`
- navegador: O aviso no Navegador aparece abaixo do site, com o painel aberto ou recolhido — `test/e2e-ui.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Base visual, estrutura e navegador | `npm run typecheck` | 1 |
| 2. Comparação de períodos e agrupamento por semana | `npx vitest run test/metrics.test.ts` | 1 |
| 3. Testes da interface nova e dos caminhos que mudaram | `xvfb-run -a npx vitest run test/e2e-ui.test.ts` | 1 |

## Scope

- src/renderer/src/**
- src/main/browsers/embedded.ts
- src/main/browsers/port.ts
- src/main/index.ts
- src/preload/index.ts
- src/shared/types.ts
- src/shared/metrics.ts
- src/renderer/src/ObservabilityPage.tsx
- test/metrics.test.ts
- test/e2e*.ts
- test/app.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
