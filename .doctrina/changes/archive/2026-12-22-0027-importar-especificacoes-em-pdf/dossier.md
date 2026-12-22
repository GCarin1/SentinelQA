# Dossier — 0027-importar-especificacoes-em-pdf

**Importar especificações em PDF** · lane product

**Why.** Importar especificações em arquivos PDF

## What changed

- base-de-conhecimento: Quando o usuário importa um PDF, o sistema deve guardar o texto das páginas, sem as imagens.

## How it is known to work

- base-de-conhecimento: O texto das páginas é lido em ordem, e um PDF sem texto é recusado com o motivo — `test/pdf.test.ts`
- base-de-conhecimento: Um PDF importado aparece como especificação — `test/e2e-examples.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Leitura do PDF | `npx vitest run test/pdf.test.ts` | 1 |

## Scope

- src/main/pdf.ts
- src/main/index.ts
- src/renderer/src/KnowledgePage.tsx
- test/**
- README.md
- package.json
- package-lock.json

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
