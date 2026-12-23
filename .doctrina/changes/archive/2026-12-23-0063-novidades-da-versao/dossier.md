# Dossier — 0063-novidades-da-versao

**Novidades da versão** · lane product

**Why.** Mostrar as notas da versão nova antes de baixar, com um botão Novidades ao lado do Atualizar e uma seção provisória nas Configurações, junto do Perfil

## What changed

- distribuicao: Quando existe uma versão nova, o sistema deve oferecer, ao lado do botão de atualização, as notas dela antes do download.
- distribuicao: Quando o usuário abre Novidades nas Configurações, o sistema deve mostrar as notas das versões que pode baixar, da instalada e das anteriores do canal escolhido.
- distribuicao: Quando as notas não podem ser lidas, o sistema deve informar o motivo e permitir tentar de novo.

## How it is known to work

- distribuicao: As notas publicadas são lidas sem hash, commit nem instruções de instalação, no canal do usuário — `test/notes.test.ts`
- distribuicao: O botão ao lado do Atualizar abre as notas da versão nova — `test/e2e-lessons.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Leitura das notas, botão e seção | `npx vitest run test/notes.test.ts` | 1 |
| 2. Uso na tela | `xvfb-run -a npx vitest run test/e2e-lessons.test.ts` | 1 |

## Scope

- src/**
- test/notes.test.ts
- test/e2e-lessons.test.ts
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
