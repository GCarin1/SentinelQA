# Spec — exportacao

**Capability:** exportacao
**Status:** active
**Implementation:** partial — Jira e Businessmap provados com servidores simulados; falta conta real e abrir a nota no Obsidian
**Realizes:** SC5
**Depends on:** captura-de-bugs
**Last updated:** 2026-12-22
**Version:** 0.6.0

## Purpose

Leva os bugs para as ferramentas em que o time do QA já trabalha.

## Requirements (EARS)

### Ubiquitous

- O sistema deve exportar bugs para Jira, Businessmap, Markdown e Obsidian.

### Event-driven

- Quando o usuário exporta para Jira ou Businessmap, o sistema deve criar o item no projeto ou quadro escolhido e guardar o endereço dele no bug.
- Quando o usuário exporta para Obsidian, o sistema deve gravar a nota em Markdown na pasta do cofre escolhido.
- Quando uma exportação falha, o sistema deve preservar o bug e exibir o motivo.
- Quando a ferramenta cria o item mas recusa parte do conteúdo, o sistema deve guardar o endereço e dizer o que ficou de fora.
- Quando o usuário exporta o relatório, o sistema deve gravar um HTML único com o resultado mais recente de cada teste e o motivo no passo que falhou.
- Quando um envio falha porque o destino não está configurado, o sistema deve oferecer no aviso o caminho para configurá-lo.
- Quando o usuário exporta testes, o sistema deve oferecer TypeScript com Playwright, Python com Playwright, Python com Selenium, Ruby com Selenium, JavaScript com Cypress e Robot Framework.
- Quando o usuário escolhe uma linguagem diferente de TypeScript, o sistema deve gravar uma pasta nova pronta para rodar, com os testes escolhidos, os fluxos que eles usam, os ambientes e as instruções.
- Quando um teste tem um passo que a ferramenta escolhida não faz, o sistema deve exportá-lo marcado para pular e mostrar o motivo.

### Unwanted-behavior (must-not)

- O sistema não deve enviar uma credencial por conexão sem criptografia, nem a um site ou conta diferente daquele em que ela foi informada.
- O relatório não deve conter senhas, scripts nem recursos externos.
- O sistema não deve deixar uma pasta pela metade quando a exportação falha.
- O sistema não deve gravar no código exportado uma senha, nem um dado que os testes escolhidos não usam.
- O sistema não deve exportar um teste incompleto como se ele conferisse tudo.

## Acceptance criteria

1. [verified] O Markdown exportado contém a descrição, os dados técnicos e as evidências do bug. — verified by `test/report.test.ts`
2. [verified] Um bug exportado para Jira cria uma issue e o bug guarda o endereço dela. — verified by `test/e2e-data.test.ts`
3. [verified] Um bug exportado para Businessmap cria um cartão e o bug guarda o endereço dele. — verified by `test/e2e-data.test.ts`
4. [unverified] A nota exportada abre no Obsidian com a captura de tela visível.
5. [verified] Uma credencial inválida mostra o motivo da falha e mantém o bug salvo. — verified by `test/trackers.test.ts`
6. [verified] Um anexo recusado mantém o endereço do item e mostra o motivo — verified by `test/trackers.test.ts`
7. [verified] Mudar a conta ou o site apaga a credencial guardada — verified by `test/e2e-data.test.ts`
8. [verified] Com o mascaramento ligado, nenhum dado sensível reconhecido chega ao Jira, ao Businessmap ou ao Obsidian — verified by `test/trackers.test.ts`
9. [verified] O relatório traz totais e o motivo da falha, sem senha nem código do site testado — verified by `test/report-tests.test.ts`
10. [verified] O botão grava o arquivo com o resultado da última execução — verified by `test/e2e-tests.test.ts`
11. [verified] Uma captura que sumiu interrompe a exportação com o motivo e sem criar a pasta — verified by `test/report.test.ts`
12. [verified] O relatório HTML sai sem a senha escrita em um passo, com o mascaramento ligado ou desligado — verified by `test/regression.test.ts`
13. [verified] o aviso do Jira sem configuração leva às Configurações — verified by `test/e2e-bugs.test.ts`
14. Cada linguagem recebe os testes de site, sem senha, com arquivos que ela aceita, e o que ela não faz sai marcado para pular — verified by `test/automation-code.test.ts`
15. A tela exporta os testes listados em Ruby e lembra a linguagem escolhida — verified by `test/e2e-tests-list.test.ts`

## Maturity

**MVP (committed):**

- Markdown primeiro; depois Jira, Businessmap e Obsidian.

**Future (aspirational, not committed):**

- Sincronização de status.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
