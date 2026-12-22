# Dossier — 0009-exportar-importar-perfil-credenciais

**Exportar e importar o perfil sem credenciais** · lane product

**Why.** Exportar e importar o perfil sem credenciais

## What changed

- perfil: O arquivo de perfil deve levar também as especificações e os bugs com as capturas.
- perfil: Quando o usuário importa um perfil, o sistema deve somar o que é novo e manter o que já existe.
- perfil: O sistema não deve gravar nada de um arquivo danificado ou fora do formato.

## How it is known to work

- perfil: Importar o mesmo arquivo duas vezes não duplica nada — `test/profile.test.ts`
- perfil: Um arquivo danificado ou alterado é recusado por inteiro, com o motivo — `test/profile.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Formato do perfil, exportação e importação | `npx vitest run test/profile.test.ts` | 1 |
| 2. Botões na interface e prova no aplicativo | `npm run build` | 1 |

## Scope

- src/main/profile.ts
- src/main/store.ts
- src/main/index.ts
- src/shared/**
- package.json
- package-lock.json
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
