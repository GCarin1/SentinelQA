# Dossier — 0007-pagina-observabilidade-metricas-qa

**Página de observabilidade com métricas de QA e atividade dos agentes por período** · lane product

**Why.** Página de observabilidade com métricas de QA e atividade dos agentes por período

## What changed

- observabilidade: Quando o usuário escolhe um período, o sistema deve recalcular todos os números e gráficos da página para ele.

## How it is known to work

- observabilidade: As execuções são somadas pelo dia local, e a soma da tabela é igual ao total — `test/e2e-data.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Cálculo das métricas e página | `npx vitest run test/metrics.test.ts` | 1 |
| 2. Prova no aplicativo e documentação | `npm run build` | 1 |

## Scope

- src/shared/metrics.ts
- src/shared/types.ts
- src/main/index.ts
- src/main/store.ts
- src/preload/index.ts
- src/renderer/src/**
- test/e2e-data.test.ts
- test/e2e-agent.test.ts
- test/metrics.test.ts
- README.md
- package-lock.json — added: Beta 4, entregue em conjunto
- package.json — added: Beta 4, entregue em conjunto
- src/main/agents/api.ts — added: Beta 4, entregue em conjunto
- src/main/exporter.ts — added: Beta 4, entregue em conjunto
- src/main/index.ts — added: Beta 4, entregue em conjunto
- src/main/store.ts — added: Beta 4, entregue em conjunto
- src/main/vault.ts — added: Beta 4, entregue em conjunto
- src/preload/index.ts — added: Beta 4, entregue em conjunto
- src/renderer/src/App.tsx — added: Beta 4, entregue em conjunto
- src/renderer/src/BugsPage.tsx — added: Beta 4, entregue em conjunto
- src/renderer/src/SettingsPage.tsx — added: Beta 4, entregue em conjunto
- src/renderer/src/styles.css — added: Beta 4, entregue em conjunto
- src/shared/connectors.ts — added: Beta 4, entregue em conjunto
- src/shared/markdown.ts — added: Beta 4, entregue em conjunto
- src/shared/types.ts — added: Beta 4, entregue em conjunto
- test/fixtures.ts — added: Beta 4, entregue em conjunto
- src/main/http.ts — added: Beta 4, entregue em conjunto
- src/main/profile.ts — added: Beta 4, entregue em conjunto
- src/main/trackers.ts — added: Beta 4, entregue em conjunto
- src/renderer/src/ObservabilityPage.tsx — added: Beta 4, entregue em conjunto
- src/renderer/src/TextSetting.tsx — added: Beta 4, entregue em conjunto
- src/renderer/src/TrackerSettings.tsx — added: Beta 4, entregue em conjunto
- src/shared/blocks.ts — added: Beta 4, entregue em conjunto
- src/shared/metrics.ts — added: Beta 4, entregue em conjunto
- src/shared/trackers.ts — added: Beta 4, entregue em conjunto
- test/e2e-data.test.ts — added: Beta 4, entregue em conjunto
- test/metrics.test.ts — added: Beta 4, entregue em conjunto
- test/profile.test.ts — added: Beta 4, entregue em conjunto
- test/tracker-server.ts — added: Beta 4, entregue em conjunto
- test/trackers.test.ts — added: Beta 4, entregue em conjunto

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
