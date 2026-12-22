# Spec — testes

**Capability:** testes
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC3
**Depends on:** navegador
**Last updated:** 2026-12-22
**Version:** 0.2.0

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
- Quando o usuário escolhe um navegador, o sistema deve reexecutar os testes nele.

### Unwanted-behavior (must-not)

- O sistema não deve alterar um teste salvo por correção da IA sem a aprovação do usuário.

## Acceptance criteria

1. [verified] Um teste gerado pela IA aparece em Gherkin e o código só aparece quando solicitado. — verified by `test/e2e-agent.test.ts`
2. [verified] Um teste salvo é reexecutado com todos os conectores de IA desligados. — verified by `test/e2e-agent.test.ts`
3. [verified] Uma correção proposta para um seletor quebrado só altera o teste depois da aprovação. — verified by `test/e2e-agent.test.ts`
4. [verified] Os testes salvos rodam no Chrome, em paralelo e sem IA — verified by `test/e2e-parallel.test.ts`

## Maturity

**MVP (committed):**

- Testes de interface e de API, reexecução e correção aprovada.

**Future (aspirational, not committed):**

- Agendamento de execuções.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
