# Spec — modo-agente

**Capability:** modo-agente
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC2, SC3
**Depends on:** conectores-de-agente, navegador, base-de-conhecimento, testes
**Last updated:** 2026-12-22
**Version:** 0.1.0

## Purpose

Aba em que o QA conversa com a IA e a vê operar o navegador, criar testes e explorar o sistema.

## Requirements (EARS)

### Ubiquitous

- O sistema deve oferecer uma aba dedicada ao modo agente.

### Event-driven

- Quando o usuário faz um pedido ao agente, o sistema deve permitir que o agente navegue e interaja com a página no navegador embutido.
- Quando o agente faz um teste exploratório, o sistema deve salvar o caminho percorrido como teste reexecutável.

### State-driven

- Enquanto o agente está em execução, o sistema deve exibir cada ação e o resultado dela.

## Acceptance criteria

1. [unverified] Um pedido em linguagem natural faz o agente navegar e interagir com uma página de exemplo.
2. [unverified] Uma exploração concluída gera ao menos um teste em Gherkin no repositório de testes.
3. [unverified] Cada ação do agente aparece na aba com nome, parâmetros e resultado.

## Maturity

**MVP (committed):**

- Conversa, ações no navegador e exploração com teste salvo.

**Future (aspirational, not committed):**

- Mais de um agente em paralelo.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
