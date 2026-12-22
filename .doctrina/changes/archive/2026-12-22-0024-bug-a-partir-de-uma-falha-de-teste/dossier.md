# Dossier — 0024-bug-a-partir-de-uma-falha-de-teste

**Bug a partir de uma falha de teste** · lane product

**Why.** Relatar um bug a partir de um teste que falhou

## What changed

- captura-de-bugs: Quando um teste falha, o sistema deve oferecer ao usuário a opção de relatar um bug e mostrar os bugs já relatados a partir desse teste.
- captura-de-bugs: Quando o usuário relata um bug a partir de um teste que falhou, o sistema deve preencher o relato com a tela da falha, os passos até o que falhou, a mensagem, o navegador, o ambiente e a linha de exemplo.
- captura-de-bugs: O sistema não deve transformar uma falha de teste em bug sem a confirmação do usuário.
- captura-de-bugs: O sistema não deve incluir no relato senhas de testes, de ambientes ou de tabelas de exemplos.

## How it is known to work

- captura-de-bugs: Um teste que falhou abre um relato com tela, passos, mensagem, navegador e ambiente preenchidos — `test/e2e-examples.test.ts`
- captura-de-bugs: Descartar o relato não cria bug; só a confirmação salva — `test/e2e-examples.test.ts`
- captura-de-bugs: As senhas usadas no teste não aparecem no relato, no Markdown nem no pedido à IA — `test/test-bug.test.ts`
- captura-de-bugs: Um teste mostra os bugs já relatados a partir dele e abre cada um — `test/e2e-examples.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Relato montado a partir da falha, sem senhas | `npx vitest run` | 3 |
| 2. Ação na página Testes e prova no aplicativo | `npm run build` | 1 |

## Scope

- src/shared/**
- src/main/**
- test/**
- src/preload/index.ts
- src/renderer/src/**
- README.md

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-22 (Risk: high) — captura-de-bugs

## Cost

- not measured
