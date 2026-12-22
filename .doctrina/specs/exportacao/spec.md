# Spec — exportacao

**Capability:** exportacao
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC5
**Depends on:** captura-de-bugs
**Last updated:** 2026-12-22
**Version:** 0.1.0

## Purpose

Leva os bugs para as ferramentas em que o time do QA já trabalha.

## Requirements (EARS)

### Ubiquitous

- O sistema deve exportar bugs para Jira, Businessmap, Markdown e Obsidian.

### Event-driven

- Quando o usuário exporta para Jira ou Businessmap, o sistema deve criar o item no projeto ou quadro escolhido e guardar o endereço dele no bug.
- Quando o usuário exporta para Obsidian, o sistema deve gravar a nota em Markdown na pasta do cofre escolhido.
- Quando uma exportação falha, o sistema deve preservar o bug e exibir o motivo.

## Acceptance criteria

1. [unverified] O Markdown exportado contém a descrição, os dados técnicos e as evidências do bug.
2. [unverified] Um bug exportado para Jira cria uma issue e o bug guarda o endereço dela.
3. [unverified] Um bug exportado para Businessmap cria um cartão e o bug guarda o endereço dele.
4. [unverified] A nota exportada abre no Obsidian com a captura de tela visível.
5. [unverified] Uma credencial inválida mostra o motivo da falha e mantém o bug salvo.

## Maturity

**MVP (committed):**

- Markdown primeiro; depois Jira, Businessmap e Obsidian.

**Future (aspirational, not committed):**

- Sincronização de status.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
