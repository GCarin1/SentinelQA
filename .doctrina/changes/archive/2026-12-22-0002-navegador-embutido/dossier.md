# Dossier — 0002-navegador-embutido

**Navegador embutido** · lane product

**Why.** Navegador embutido com viewport, inspeção de elementos, rede e console

## What changed

- no spec requirement changed

## How it is known to work

- no criterion was proven by this change

| Task | Proven by | Runs |
|---|---|---|
| 1. Processo principal e navegador | `npm run typecheck` | 1 |
| 2. Interface do navegador | `npm run build` | 1 |
| 3. Teste ponta a ponta | `xvfb-run -a npm run test:e2e` | 1 |

## Scope

- src/main/index.ts
- src/main/browser.ts
- src/main/inspect-element.ts
- src/main/image.ts
- src/preload/**
- electron.vite.config.ts
- tsconfig.json
- vitest.config.mts
- src/renderer/**
- src/shared/types.ts
- test/e2e.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
