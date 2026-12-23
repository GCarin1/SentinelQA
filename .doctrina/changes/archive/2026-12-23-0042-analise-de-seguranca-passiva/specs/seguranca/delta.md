# Spec Delta — capability: seguranca

**Operation:** ADDED
**Target spec on apply:** `.doctrina/specs/seguranca/spec.md`

---

<!-- delta body below -->

# Spec — seguranca

**Capability:** seguranca
**Status:** active
**Implementation:** verified — e2e em Linux; falta uso em Windows
**Realizes:** SC1, SC3
**Depends on:** navegador, testes, captura-de-bugs
**Last updated:** 2026-12-22
**Version:** 0.1.0

## Purpose

Aponta problemas de segurança visíveis na página que o QA está acessando, sem atacar o sistema, e os leva para bugs e testes.

## Requirements (EARS)

### Ubiquitous

- O sistema deve analisar só o que a página já carregou, sem enviar pedidos ao site testado.
- O sistema deve mostrar em cada achado a gravidade, o risco, a evidência mascarada, a correção e a referência.
- O sistema deve informar que a análise não prova que o site é seguro.

### Event-driven

- Quando o usuário pede a análise, o sistema deve conferir HTTPS, cabeçalhos, cookies, dados expostos e bibliotecas JavaScript da página aberta.
- Quando uma biblioteca tem falha publicada, o sistema deve mostrar a versão encontrada, o identificador da falha, a versão que a corrige e a data da base usada.
- Quando o usuário transforma um achado em bug, o sistema deve preencher o relato com a evidência mascarada, a página e a correção sugerida.
- Quando um teste tem o passo de segurança, o sistema deve falhar se houver problema da gravidade escolhida ou maior que não foi aceito.
- Quando o usuário aceita um problema conhecido, o sistema deve exigir o motivo, guardar quem aceitou e uma validade opcional, e mostrá-los no resultado.

### Unwanted-behavior (must-not)

- O sistema não deve mostrar, guardar nem exportar o valor de um cookie, token ou senha encontrado.
- O sistema não deve apresentar como falha um cabeçalho que não se aplica àquele tipo de resposta ou a um endereço local.
- O sistema não deve enviar para fora o endereço nem o conteúdo da página analisada.
- O sistema não deve continuar tratando como aceito um problema cuja validade venceu.
- O sistema não deve deixar o aplicativo parado por causa do conteúdo da página analisada.

## Acceptance criteria

1. [verified] Cada regra encontra o problema em uma resposta com defeito e não o aponta em uma correta — verified by `test/security-rules.test.ts`
2. [verified] Uma versão vulnerável de biblioteca é apontada com CVE e correção, e a corrigida não — verified by `test/security-rules.test.ts`
3. [verified] Nenhum valor de cookie, token ou senha aparece nos achados — verified by `test/security-rules.test.ts`
4. [verified] Um endereço local sem HTTPS não é tratado como falha de transporte — verified by `test/security-rules.test.ts`
5. [verified] Analisar a página não gera nenhum pedido ao servidor dela — verified by `test/e2e-security.test.ts`
6. [verified] Um achado vira bug com evidência mascarada e só depois da confirmação — verified by `test/e2e-security.test.ts`
7. [verified] O passo falha no embutido e no Chrome com o mesmo problema, e passa quando ele é aceito com motivo — verified by `test/e2e-security-step.test.ts`
8. [verified] No projeto exportado, a verificação falha e passa nas mesmas páginas — verified by `test/e2e-security-step.test.ts`
9. [verified] Um problema aceito volta a derrubar o teste depois da validade — verified by `test/security-rules.test.ts`
10. [verified] Um aceite não vale para outro servidor, outra página nem um problema mais grave — verified by `test/security-rules.test.ts`
11. [verified] Nomes, respostas e scripts feitos para travar a análise terminam em poucos segundos — verified by `test/security-rules.test.ts`

## Maturity

**MVP (committed):**

- Análise passiva da página aberta e como passo de teste.

**Future (aspirational, not committed):**

- Varredura ativa em ambientes liberados pelo usuário.

## Out of scope for this spec

- Teste de invasão e análise do código-fonte do sistema.
