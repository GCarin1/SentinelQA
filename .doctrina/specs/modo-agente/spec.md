# Spec — modo-agente

**Capability:** modo-agente
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC2, SC3
**Depends on:** conectores-de-agente, navegador, base-de-conhecimento, testes
**Last updated:** 2026-12-22
**Version:** 0.3.0

## Purpose

Aba em que o QA conversa com a IA e a vê operar o navegador, criar testes e explorar o sistema.

## Requirements (EARS)

### Ubiquitous

- O sistema deve oferecer uma aba dedicada ao modo agente.

### Event-driven

- Quando o usuário faz um pedido ao agente, o sistema deve permitir que o agente navegue e interaja com a página no navegador escolhido pelo usuário.
- Quando o agente faz um teste exploratório, o sistema deve salvar o caminho percorrido como teste reexecutável.
- Quando o usuário orienta um agente em execução, o sistema deve entregar a orientação só a esse agente.
- Quando o pedido cobre o mesmo caminho com dados diferentes, o sistema deve salvar o teste com a tabela de exemplos proposta pela IA e avisar quais linhas ainda não foram executadas.

### State-driven

- Enquanto o agente está em execução, o sistema deve exibir cada ação e o resultado dela.
- Enquanto houver agentes em execução, o sistema deve permitir iniciar outros em navegadores e viewports diferentes.

### Unwanted-behavior (must-not)

- O agente não deve abrir endereços nem enviar requisições diretas a servidores que não estejam no pedido nem sejam usados pela página testada.
- O sistema não deve perder o caminho percorrido quando a tabela proposta não combina com os passos; deve salvar o teste sem ela e dizer o motivo.

## Acceptance criteria

1. [verified] Um pedido em linguagem natural faz o agente navegar e interagir com uma página de exemplo. — verified by `test/e2e-agent.test.ts`
2. [verified] Uma exploração concluída gera ao menos um teste em Gherkin no repositório de testes. — verified by `test/e2e-agent.test.ts`
3. [verified] Cada ação do agente aparece na aba com nome, parâmetros e resultado. — verified by `test/e2e-agent.test.ts`
4. [verified] Três agentes trabalham ao mesmo tempo em navegadores e viewports diferentes, e cada um salva o próprio teste — verified by `test/e2e-parallel.test.ts`
5. [verified] Um pedido para sair do sistema testado é bloqueado com o motivo — verified by `test/e2e-agent.test.ts`
6. [verified] A primeira linha da tabela refaz o caminho percorrido, e uma tabela que não combina é recusada com o motivo — verified by `test/data.test.ts`
7. [verified] O teste criado pela IA com exemplos roda todas as linhas sem chamar a IA — verified by `test/e2e-parallel.test.ts`

## Maturity

**MVP (committed):** conversa, ações no navegador escolhido, exploração com teste salvo e até seis agentes em paralelo. **Future (aspirational, not committed):** reaproveitar o login entre navegadores.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
