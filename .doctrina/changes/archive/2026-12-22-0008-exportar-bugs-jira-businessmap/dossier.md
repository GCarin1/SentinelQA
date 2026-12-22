# Dossier — 0008-exportar-bugs-jira-businessmap

**Exportar bugs para Jira, Businessmap e Obsidian** · lane product

**Why.** Exportar bugs para Jira, Businessmap e Obsidian

## What changed

- exportacao: Quando a ferramenta cria o item mas recusa parte do conteúdo, o sistema deve guardar o endereço e dizer o que ficou de fora.
- exportacao: O sistema não deve enviar uma credencial por conexão sem criptografia, nem a um site ou conta diferente daquele em que ela foi informada.

## How it is known to work

- exportacao: Um anexo recusado mantém o endereço do item e mostra o motivo — `test/trackers.test.ts`
- exportacao: Mudar a conta ou o site apaga a credencial guardada — `test/e2e-data.test.ts`
- exportacao: Com o mascaramento ligado, nenhum dado sensível reconhecido chega ao Jira, ao Businessmap ou ao Obsidian — `test/trackers.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Conversão do relato e clientes do Jira, do Businessmap e do Obsidian | `npx vitest run test/trackers.test.ts` | 1 |
| 2. Configuração dos destinos e envio pela interface | `npm run build` | 1 |

## Scope

- src/main/trackers.ts
- src/main/exporter.ts
- src/main/http.ts
- src/main/vault.ts
- src/main/store.ts
- src/main/agents/api.ts
- src/shared/**
- src/main/index.ts
- src/preload/index.ts
- src/renderer/src/**
- test/**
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
