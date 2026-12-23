# Dossier — 0065-gerar-instalador-mac-apple

**Gerar o instalador do Mac Apple Silicon na máquina Intel, sem depender da fila do GitHub** · lane product

**Why.** Gerar o instalador do Mac Apple Silicon na máquina Intel, sem depender da fila do GitHub

## What changed

- distribuicao: O sistema deve gerar os instaladores do Mac para os dois processadores sem depender de uma máquina com Apple Silicon.
- distribuicao: Quando a versão traz um instalador de Apple Silicon que não foi aberto em um Mac com esse processador, as notas devem dizer isso.

## How it is known to work

- distribuicao: As notas dizem que o instalador de Apple Silicon não foi aberto antes de publicar — `test/release.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Gerar, conferir e avisar nas notas | `npx vitest run test/release.test.ts` | 1 |

## Scope

- .github/workflows/release.yml
- electron-builder.yml
- scripts/check-install.mjs
- scripts/release.mjs
- README.md
- test/release.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
