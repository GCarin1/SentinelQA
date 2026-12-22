# Dossier — 0048-conhecimento-aprendido-pelo-agente

**Conhecimento aprendido pelo agente** · lane product

**Why.** O agente registra o que aprendeu em uma pasta de arquivos que a pessoa pode alterar, apagar e completar

## What changed

- base-de-conhecimento: Quando o agente comprova algo que poupa trabalho nos próximos pedidos, o sistema deve guardar a anotação como arquivo em uma pasta e fornecê-la aos agentes seguintes.
- base-de-conhecimento: Quando o usuário altera, apaga ou acrescenta uma anotação, no aplicativo ou na pasta, o sistema deve usar a versão dele e identificá-la como dele.
- base-de-conhecimento: Quando há um ambiente escolhido, o sistema deve oferecer ao agente os dados dele pelo nome, para preencher e criar registros sem pedir ao usuário.
- base-de-conhecimento: O agente não deve alterar uma anotação que o usuário escreveu ou corrigiu.
- base-de-conhecimento: O sistema não deve enviar à IA nem guardar em uma anotação o valor de um dado secreto.

## How it is known to work

- base-de-conhecimento: Uma anotação alterada por fora passa a ser da pessoa, e o agente não a sobrescreve — `test/lessons.test.ts`
- base-de-conhecimento: O agente preenche com os dados do ambiente, guarda o que aprendeu, e o valor secreto não chega à IA — `test/e2e-lessons.test.ts`
- base-de-conhecimento: O agente seguinte lê o que a pessoa corrigiu, acrescentou e pôs na pasta — `test/e2e-lessons.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Aprendizados, dados do ambiente, tela e README | `xvfb-run -a npx vitest run test/lessons.test.ts test/profile.test.ts test/e2e-lessons.test.ts` | 1 |

## Scope

- src/**
- test/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
