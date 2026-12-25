# Dossier — 0101-busca-geral-atalho-teste

**Busca geral com atalho: teste, bug, tela, roteiro, página e configuração** · lane runtime

**Why.** Busca geral com atalho: teste, bug, tela, roteiro, página e configuração

## What changed

- perfil: Quando a pessoa usa o atalho da busca geral ou Buscar na barra lateral, o sistema deve procurar em testes, testes manuais, bugs, telas, páginas e configurações, por nome ou número, e abrir o item escolhido.

## How it is known to work

- perfil: A busca acha sem acento e em qualquer ordem, põe o número exato em primeiro e abre cada tipo de item pelo teclado — `test/e2e-search.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Ordenar o que foi achado, por tipo e com o número exato em primeiro | `npx vitest run test/search.test.ts test/shortcuts.test.ts` | 1 |
| 2. Mostrar a janela de busca e abrir cada tipo de item | `npm run typecheck` | 1 |

## Scope

- src/shared/search.ts
- src/shared/shortcuts.ts
- test/search.test.ts
- test/shortcuts.test.ts
- src/renderer/src/SearchPanel.tsx
- src/renderer/src/App.tsx
- src/renderer/src/SettingsPage.tsx
- src/renderer/src/ManualPage.tsx
- src/renderer/src/styles/telas.css
- test/e2e-search.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
