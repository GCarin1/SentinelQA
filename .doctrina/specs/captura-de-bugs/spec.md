# Spec — captura-de-bugs

**Capability:** captura-de-bugs
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC1
**Depends on:** navegador
**Last updated:** 2026-12-22
**Version:** 0.5.0
**Risk:** high

## Purpose

Transforma o que o QA vê no navegador em um relato de bug completo, para interface e para API, escrito à mão ou com apoio da IA.

## Requirements (EARS)

### Ubiquitous

- O sistema deve armazenar os bugs localmente, com evidências e especificações técnicas.
- O sistema deve permitir que o usuário ative ou desative o mascaramento de dados sensíveis.
- O sistema deve mostrar o status de cada bug: aberto, corrigido ou validado.

### Event-driven

- Quando o usuário relata um bug a partir de um elemento, o sistema deve preencher o relato com captura de tela, seletor, dimensões, URL e viewport.
- Quando o usuário relata um bug a partir de uma requisição, o sistema deve preencher o relato com método, URL, status, cabeçalhos, corpo e resposta.
- Quando o usuário envia o relato ao agente, o sistema deve devolver título e descrição organizados para revisão.
- Quando o usuário pede ao agente que crie o bug, o sistema deve salvar o bug criado pelo agente.
- Quando um teste falha, o sistema deve oferecer ao usuário a opção de relatar um bug e mostrar os bugs já relatados a partir desse teste.
- Quando o usuário relata um bug a partir de um teste que falhou, o sistema deve preencher o relato com a tela da falha, os passos até o que falhou, a mensagem, o navegador, o ambiente e a linha de exemplo.
- Quando o usuário marca uma captura, o sistema deve desenhar caixas e setas sobre ela e permitir desfazer antes de aplicar.
- Quando o usuário cobre uma área da captura, o sistema deve substituir os pixels da área por uma cor opaca na imagem salva, exportada e enviada.
- Quando o usuário pede para retestar um bug ligado a um teste, o sistema deve executar o teste e sugerir o status pelo resultado.
- Quando o usuário pede para retestar um bug sem teste ligado, o sistema deve abrir no navegador a página em que ele foi relatado.

### State-driven

- Enquanto o mascaramento está ativo, o sistema deve ocultar senhas, tokens e dados pessoais reconhecidos no texto enviado à IA e no texto exportado.

### Unwanted-behavior (must-not)

- O sistema não deve deixar o conteúdo capturado do site encerrar o bloco de evidência do pedido à IA nem criar outro.
- O sistema não deve transformar uma falha de teste em bug sem a confirmação do usuário.
- O sistema não deve incluir no relato senhas de testes, de ambientes ou de tabelas de exemplos.
- O sistema não deve guardar a versão descoberta de uma captura depois que a cobertura é aplicada.
- O sistema não deve trocar a imagem de um bug salvo sem a confirmação do usuário.
- O sistema não deve mudar o status de um bug sem a confirmação do usuário.

## Acceptance criteria

1. [verified] Um bug relatado a partir de um elemento abre com captura, seletor, dimensões, URL e viewport preenchidos. — verified by `test/e2e.test.ts`
2. [verified] Um bug relatado a partir de uma requisição com status 500 abre com os dados da requisição e da resposta preenchidos. — verified by `test/e2e.test.ts`
3. [verified] O texto proposto pelo agente aparece para revisão e preserva as evidências originais. — verified by `test/e2e.test.ts`
4. [verified] Um bug salvo continua disponível depois de reiniciar o aplicativo. — verified by `test/e2e.test.ts`
5. [verified] Com o mascaramento ativo, nenhum segredo da evidência aparece na exportação nem no pedido à IA; desativado, a evidência sai completa. — verified by `test/report.test.ts`
6. [verified] Um corpo grande não tira do pedido à IA a resposta nem os erros, e um conteúdo copiado não fecha o bloco de evidência — verified by `test/report.test.ts`
7. [verified] Um teste que falhou abre um relato com tela, passos, mensagem, navegador e ambiente preenchidos — verified by `test/e2e-examples.test.ts`
8. [verified] Descartar o relato não cria bug; só a confirmação salva — verified by `test/e2e-examples.test.ts`
9. [verified] As senhas usadas no teste não aparecem no relato, no Markdown nem no pedido à IA — verified by `test/test-bug.test.ts`
10. [verified] Um teste mostra os bugs já relatados a partir dele e abre cada um — verified by `test/e2e-examples.test.ts`
11. [verified] Os pixels cobertos saem opacos no arquivo salvo e na exportação em Markdown — verified by `test/e2e-marks.test.ts`
12. [verified] Depois de aplicar a cobertura, nenhum arquivo do aplicativo contém a imagem original — verified by `test/e2e-marks.test.ts`
13. [verified] Caixas e setas aparecem na imagem no lugar e na proporção em que foram desenhadas — verified by `test/marks.test.ts`
14. [verified] Um bug salvo por uma versão anterior aparece como aberto, e o status acompanha o Markdown e o perfil — verified by `test/bug-status.test.ts`
15. [verified] Um reteste que passa sugere validado e só grava depois da confirmação — verified by `test/e2e-bug-status.test.ts`
16. [verified] A lista de bugs filtra por status — verified by `test/e2e-bug-status.test.ts`

## Maturity

**MVP (committed):**

- Relato de interface e de API, captura de tela, apoio do agente.

**Future (aspirational, not committed):**

- Anotações sobre a captura e gravação de vídeo.

## Out of scope for this spec

- O que está em Future e nos Non-goals de `product.md`.
