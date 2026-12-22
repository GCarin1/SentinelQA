# Spec — base-de-conhecimento

**Capability:** base-de-conhecimento
**Status:** active
**Implementation:** verified — testes unitários e e2e
**Realizes:** SC3
**Last updated:** 2026-12-22
**Version:** 0.5.0

## Purpose

Dá ao agente o contexto para saber o que validar: as especificações do sistema testado e uma base de práticas de teste de front e back.

## Requirements (EARS)

### Ubiquitous

- O sistema deve incluir uma base de conhecimento de testes de front e de back.

### Event-driven

- Quando o usuário adiciona especificações do sistema testado, o sistema deve armazená-las para uso do agente.
- Quando o agente cria ou explora testes, o sistema deve fornecer a ele as especificações e a base de conhecimento.
- Quando o usuário importa um contrato OpenAPI 3 ou Swagger 2, o sistema deve guardar um resumo por operação com parâmetros, corpo, limites, respostas e autenticação.
- Quando o usuário importa um documento do Word, o sistema deve guardar títulos, textos, listas e tabelas, sem as imagens.
- Quando o usuário importa um PDF, o sistema deve guardar o texto das páginas, sem as imagens.

### Unwanted-behavior (must-not)

- O sistema não deve guardar um documento sem texto ou que não consegue ler; deve dizer qual arquivo e o motivo.

## Acceptance criteria

1. [verified] Uma regra presente só na especificação adicionada aparece em um cenário gerado pelo agente. — verified by `test/e2e-agent.test.ts`
2. [verified] Sem especificação adicionada, o agente ainda recebe a base de conhecimento de testes. — verified by `test/steps.test.ts`
3. [verified] Um contrato em YAML e o mesmo em JSON geram o mesmo resumo, com campos obrigatórios e limites — verified by `test/openapi.test.ts`
4. [verified] De um contrato com centenas de operações, a IA recebe a que o pedido menciona — verified by `test/openapi.test.ts`
5. [verified] Títulos, listas e tabelas do documento continuam reconhecíveis, e o texto excluído fica de fora — verified by `test/docx.test.ts`
6. [verified] Um documento do Word importado aparece como especificação — verified by `test/e2e-examples.test.ts`
7. [verified] O texto das páginas é lido em ordem, e um PDF sem texto é recusado com o motivo — verified by `test/pdf.test.ts`
8. [verified] Um PDF importado aparece como especificação — verified by `test/e2e-examples.test.ts`

## Maturity

**MVP (committed):**

- Especificações em texto e Markdown, base embutida de front e back.

**Future (aspirational, not committed):**

- Importação de OpenAPI, PDF e páginas de Jira.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
