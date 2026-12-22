# Dossier — 0022-importar-documentos-do-word

**Importar documentos do Word** · lane product

**Why.** Importar especificações em arquivos do Word

## What changed

- base-de-conhecimento: Quando o usuário importa um documento do Word, o sistema deve guardar títulos, textos, listas e tabelas, sem as imagens.
- base-de-conhecimento: O sistema não deve guardar um documento sem texto ou que não consegue ler; deve dizer qual arquivo e o motivo.

## How it is known to work

- base-de-conhecimento: Títulos, listas e tabelas do documento continuam reconhecíveis, e o texto excluído fica de fora — `test/docx.test.ts`
- base-de-conhecimento: Um documento do Word importado aparece como especificação — `test/e2e-examples.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Leitura do documento | `npx vitest run test/docx.test.ts` | 1 |

## Scope

- src/main/docx.ts
- src/main/index.ts
- src/renderer/src/KnowledgePage.tsx
- test/docx.test.ts
- test/e2e-examples.test.ts
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
