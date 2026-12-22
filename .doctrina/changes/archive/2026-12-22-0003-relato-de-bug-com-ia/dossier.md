# Dossier — 0003-relato-de-bug-com-ia

**Relato de bug com IA** · lane product

**Why.** Relatar bugs de interface e API com apoio do Claude ou Cursor por assinatura, mascaramento opcional e exportação em Markdown

## What changed

- captura-de-bugs: O sistema deve permitir que o usuário ative ou desative o mascaramento de dados sensíveis.
- captura-de-bugs: Enquanto o mascaramento está ativo, o sistema deve ocultar senhas, tokens e dados pessoais reconhecidos no texto enviado à IA e no texto exportado.
- captura-de-bugs: O sistema não deve deixar o conteúdo capturado do site encerrar o bloco de evidência do pedido à IA nem criar outro.
- exportacao: O sistema não deve deixar uma pasta pela metade quando a exportação falha.

## How it is known to work

- captura-de-bugs: Com o mascaramento ativo, nenhum segredo da evidência aparece na exportação nem no pedido à IA; desativado, a evidência sai completa. — `test/report.test.ts`
- captura-de-bugs: Um corpo grande não tira do pedido à IA a resposta nem os erros, e um conteúdo copiado não fecha o bloco de evidência — `test/report.test.ts`
- exportacao: Uma captura que sumiu interrompe a exportação com o motivo e sem criar a pasta — `test/report.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Relato, armazenamento e mascaramento | `npx vitest run test/report.test.ts` | 1 |
| 2. Conectores Claude e Cursor | `npx vitest run test/connectors.test.ts` | 1 |
| 3. Exportação em Markdown | `npx vitest run test/report.test.ts` | 1 |

## Scope

- src/main/store.ts
- src/shared/**
- test/report.test.ts
- test/fixtures.ts
- test/e2e.test.ts
- src/main/agents/**
- test/connectors.test.ts
- src/main/exporter.ts

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-22 (Risk: high) — captura-de-bugs, conectores-de-agente

## Cost

- not measured
