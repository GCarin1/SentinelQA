# Spec — testes

**Capability:** testes
**Status:** active
**Implementation:** planned — especificado antes do código
**Realizes:** SC3
**Depends on:** navegador
**Last updated:** 2026-12-22
**Version:** 0.1.0

## Purpose

Repositório de testes escritos em Gherkin. Cada passo guarda a ação estruturada que o originou, da qual sai o código Playwright.

## Requirements (EARS)

### Ubiquitous

- O sistema deve armazenar em Gherkin todos os testes criados pela IA.
- O sistema deve manter o código da automação oculto até que o usuário peça para vê-lo.

### Event-driven

- Quando o usuário pede um teste, o sistema deve gerar o cenário em Gherkin e a automação correspondente.
- Quando o usuário reexecuta um teste salvo, o sistema deve executar a automação sem chamar um modelo.
- Quando um seletor deixa de funcionar e o usuário aciona a IA, o sistema deve propor a correção para aprovação do usuário.

### Unwanted-behavior (must-not)

- O sistema não deve alterar um teste salvo por correção da IA sem a aprovação do usuário.

## Acceptance criteria

1. [unverified] Um teste gerado pela IA aparece em Gherkin e o código só aparece quando solicitado.
2. [unverified] Um teste salvo é reexecutado com todos os conectores de IA desligados.
3. [unverified] Uma correção proposta para um seletor quebrado só altera o teste depois da aprovação.

## Maturity

**MVP (committed):**

- Testes de interface e de API, reexecução e correção aprovada.

**Future (aspirational, not committed):**

- Agendamento de execuções.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
