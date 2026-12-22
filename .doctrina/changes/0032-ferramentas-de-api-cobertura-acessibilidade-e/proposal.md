# Change 0032-ferramentas-de-api-cobertura-acessibilidade-e — Ferramentas de API, cobertura, acessibilidade e comparação visual

- **Status:** proposed
- **Date:** 2026-12-22
- **Owner:**
- **Lane:** product (signals: criar)
- **Affects specs:** testes

<!--
Optional, and usually absent. The closing docs gate reads COMMAND and FLAG
names out of the prose below and asks for documentation when it finds any.
It cannot tell a change from a mention: explaining an effect, or writing a
Scope boundaries line about what this deliberately does NOT touch, names
things just as loudly as changing them would.

When that happens, say so on the record instead of forcing the close:

- **Documented surface:** n/a — names two commands to explain an effect; alters neither

`none` reads the same as `n/a`, and a BARE one silences nothing — the
reason is the declaration.
-->

## Why

Filtrar chamadas de API na Rede e no Console, detalhe completo, copiar como cURL e HAR, criar teste a partir da requisição, cabeçalhos e campos do JSON no teste de API, simular respostas da API, etiquetas e filtro por resultado nos testes, matriz de cobertura, verificação de acessibilidade e comparação visual

## What

- Rede e Console com filtros e busca, detalhe com cabeçalhos enviados e JSON formatado, cópia como cURL e exportação em HAR, sempre respeitando o mascaramento. Teste criado a partir de uma requisição, com cabeçalhos e conferência de campos do JSON. Simulação de respostas da API na aba Navegador, nos testes e no agente. Etiquetas e filtro por resultado nos testes. Matriz que liga regras dos documentos a testes. Verificação de acessibilidade da página com axe-core. Comparação da tela com uma imagem aprovada. O status do bug fica na mudança 0033, que toca uma área de risco alto.

## Scope boundaries

<!-- Anything adjacent that this change deliberately does NOT touch. -->

## Verification

<!--
How you will know the change is correctly applied. Use checkboxes: every
box here is a claim that must be PROVEN before the change is done.
`doctrina change archive` refuses to archive while any box below is
unchecked (pass --force to archive anyway and record the gap). Distinguish
"task marked done" from "verification passed" — link the evidence.
-->

- [ ] Automated checks pass (`doctrina verify`, or the project's typecheck/test/build).
- [ ] Each criterion this change writes cites the proof that exists — a test, a signed-off [manual] check — or stays [unverified] in a spec that declares `Implementation: planned — <why>` (`doctrina coverage`).

## Open questions

<!-- List unresolved decisions. Empty if none. -->
