# Spec — base-de-conhecimento

**Capability:** base-de-conhecimento
**Status:** active
**Implementation:** verified — testes unitários e e2e
**Realizes:** SC3
**Last updated:** 2026-12-22
**Version:** 0.9.2

## Purpose

Dá ao agente o contexto para saber o que validar: as especificações do sistema testado e uma base de práticas de teste de front e back.

## Requirements (EARS)

### Ubiquitous

- O sistema deve incluir uma base de conhecimento de testes funcionais, exploratórios, negativos, de front, de back, de integração e de automação, alinhada aos fundamentos do ISTQB.

### Event-driven

- Quando o usuário adiciona especificações do sistema testado, o sistema deve armazená-las para uso do agente.
- Quando o agente cria ou explora testes, o sistema deve fornecer a ele as especificações e a base de conhecimento.
- Quando o usuário importa um contrato OpenAPI 3 ou Swagger 2, o sistema deve guardar um resumo por operação com parâmetros, corpo, limites, respostas e autenticação.
- Quando o usuário importa um documento do Word, o sistema deve guardar títulos, textos, listas e tabelas, sem as imagens.
- Quando o usuário importa um PDF, o sistema deve guardar o texto das páginas, sem as imagens.
- Quando o usuário responde a uma dúvida, o sistema deve fornecer a resposta ao agente nos pedidos seguintes, junto com as especificações.
- Quando o usuário abre a cobertura, o sistema deve listar as regras de cada documento com os testes ligados e o resultado deles.
- Quando uma regra ligada a um teste muda ou some do documento, o sistema deve avisar que a ligação se perdeu.
- Quando o agente comprova algo que poupa trabalho nos próximos pedidos, o sistema deve guardar a anotação como arquivo em uma pasta e fornecê-la aos agentes seguintes.
- Quando o usuário altera, apaga ou acrescenta uma anotação, no aplicativo ou na pasta, o sistema deve usar a versão dele e identificá-la como dele.
- Quando há um ambiente escolhido, o sistema deve oferecer ao agente os dados dele pelo nome, para preencher e criar registros sem pedir ao usuário.
- Quando o usuário importa um texto em UTF-16 ou na codificação antiga do Windows, o sistema deve guardar os acentos corretos.
- Quando o usuário sai de uma especificação com alterações não salvas, o sistema deve pedir confirmação.
- Quando o usuário importa um documento com o nome de outro e conteúdo diferente, o sistema deve perguntar se troca o antigo ou mantém os dois.
- Quando o usuário troca o título de um documento, o sistema deve manter as ligações dos testes com as regras dele.

### Unwanted-behavior (must-not)

- O sistema não deve guardar um documento sem texto ou que não consegue ler; deve dizer qual arquivo e o motivo.
- O agente não deve alterar uma anotação que o usuário escreveu ou corrigiu.
- O sistema não deve enviar à IA nem guardar em uma anotação o valor de um dado secreto.

## Acceptance criteria

1. [verified] Uma regra presente só na especificação adicionada aparece em um cenário gerado pelo agente. — verified by `test/e2e-agent.test.ts`
2. [verified] Sem especificação adicionada, o agente ainda recebe a base de conhecimento de testes. — verified by `test/steps.test.ts`
3. [verified] Um contrato em YAML e o mesmo em JSON geram o mesmo resumo, com campos obrigatórios e limites — verified by `test/openapi.test.ts`
4. [verified] De um contrato com centenas de operações, a IA recebe a que o pedido menciona — verified by `test/openapi.test.ts`
5. [verified] Títulos, listas e tabelas do documento continuam reconhecíveis, e o texto excluído fica de fora — verified by `test/docx.test.ts`
6. [verified] Um documento do Word importado aparece como especificação — verified by `test/e2e-examples.test.ts`
7. [verified] O texto das páginas é lido em ordem, e um PDF sem texto é recusado com o motivo — verified by `test/pdf.test.ts`
8. [verified] Um PDF importado aparece como especificação — verified by `test/e2e-examples.test.ts`
9. [verified] A base cobre as técnicas de caixa-preta, a exploração, os níveis de teste e a automação sem redundância — verified by `test/agent.test.ts`
10. [verified] Uma dúvida mostra documento e tela, e a resposta do usuário chega ao agente seguinte — verified by `test/e2e-qa.test.ts`
11. [verified] As regras saem de itens de lista, cenários, operações de API e frases de obrigação — verified by `test/coverage.test.ts`
12. [verified] Ligar um teste a uma regra muda o estado dela e o total coberto — verified by `test/e2e-quality.test.ts`
13. [verified] Uma anotação alterada por fora passa a ser da pessoa, e o agente não a sobrescreve — verified by `test/lessons.test.ts`
14. [verified] O agente preenche com os dados do ambiente, guarda o que aprendeu, e o valor secreto não chega à IA — verified by `test/e2e-lessons.test.ts`
15. [verified] O agente seguinte lê o que a pessoa corrigiu, acrescentou e pôs na pasta — verified by `test/e2e-lessons.test.ts`
16. [verified] Um texto em UTF-8, UTF-16 ou Windows-1252 mantém os acentos — verified by `test/text.test.ts`
17. [verified] Uma especificação em edição só se perde depois da confirmação, e dois cliques em Salvar criam uma só — verified by `test/e2e-audit.test.ts`
18. [verified] Reimportar o mesmo texto não duplica, a versão nova pergunta antes de trocar e um arquivo vazio é recusado — verified by `test/e2e-ui.test.ts`
19. [verified] Renomear um documento mantém a cobertura das regras — verified by `test/regression.test.ts`

## Maturity

**MVP (committed):**

- Especificações em texto e Markdown, base embutida de front e back.

**Future (aspirational, not committed):**

- Importação de OpenAPI, PDF e páginas de Jira.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
