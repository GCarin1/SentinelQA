# Spec — testes

**Capability:** testes
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC3
**Depends on:** navegador
**Last updated:** 2026-12-22
**Version:** 0.5.0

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
- Quando o usuário grava um teste, o sistema deve transformar as ações dele no navegador embutido em passos, sem chamar um modelo.
- Quando uma ação não pode ser gravada, o sistema deve avisar o usuário durante a gravação.
- Quando o usuário salva os passos editados de um teste, o sistema deve conferir cada passo e descartar o resultado da versão anterior.
- Quando chega o dia e o horário agendados com o aplicativo aberto, o sistema deve executar os testes escolhidos e avisar o resultado.
- Quando o computador volta de uma suspensão que cobriu horários agendados, o sistema deve executar uma única vez.

### Unwanted-behavior (must-not)

- O sistema não deve alterar um teste salvo por correção da IA sem a aprovação do usuário.
- O sistema não deve expor a gravação ao site testado nem mostrar no Gherkin a senha digitada.
- O sistema não deve salvar um passo incompleto; deve dizer qual passo tem problema e manter a edição aberta.

## Acceptance criteria

1. [verified] Um teste gerado pela IA aparece em Gherkin e o código só aparece quando solicitado. — verified by `test/e2e-agent.test.ts`
2. [verified] Um teste salvo é reexecutado com todos os conectores de IA desligados. — verified by `test/e2e-agent.test.ts`
3. [verified] Uma correção proposta para um seletor quebrado só altera o teste depois da aprovação. — verified by `test/e2e-agent.test.ts`
4. [verified] Os testes salvos rodam no Chrome, em paralelo e sem IA — verified by `test/e2e-parallel.test.ts`
5. [verified] Um login feito à mão vira um teste em Gherkin que, reexecutado, envia os mesmos dados — verified by `test/e2e-record.test.ts`
6. [verified] Um clique dentro de iframe mostra o aviso de que não foi gravado — verified by `test/e2e-record.test.ts`
7. [verified] A página testada não encontra nenhum sinal da gravação no próprio contexto — verified by `test/e2e-record.test.ts`
8. [verified] Um passo vazio é recusado com o número dele — verified by `test/editing.test.ts`
9. [verified] Um teste que falhava passa depois de ter passos editados, acrescentados e reordenados — verified by `test/e2e-tests.test.ts`
10. [verified] O próximo horário respeita os dias escolhidos, e horários perdidos na suspensão geram uma só execução — verified by `test/schedule.test.ts`
11. [verified] No horário, o aplicativo executa a funcionalidade agendada e mostra o resultado — verified by `test/e2e-tests.test.ts`

## Maturity

**MVP (committed):**

- Testes de interface e de API, reexecução e correção aprovada.

**Future (aspirational, not committed):**


## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
