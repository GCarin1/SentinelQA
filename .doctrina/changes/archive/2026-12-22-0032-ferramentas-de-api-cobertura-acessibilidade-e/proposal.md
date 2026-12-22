# Change 0032-ferramentas-de-api-cobertura-acessibilidade-e — Ferramentas de API, cobertura, acessibilidade e comparação visual

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
- **Owner:** GCarin1
- **Lane:** product (signals: criar)
- **Affects specs:** testes, navegador, base-de-conhecimento, modo-agente, ponte-ide, perfil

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

- Status do bug e reteste ficam na 0033, e marcação da captura na 0030. As imagens aprovadas não vão no perfil. A verificação de acessibilidade não entra em iframes. A simulação não altera o passo de requisição à API.

## Verification

<!--
How you will know the change is correctly applied. Use checkboxes: every
box here is a claim that must be PROVEN before the change is done.
`doctrina change archive` refuses to archive while any box below is
unchecked (pass --force to archive anyway and record the gap). Distinguish
"task marked done" from "verification passed" — link the evidence.
-->

- [x] Automated checks pass (`doctrina verify`, or the project's typecheck/test/build).
- [x] Each criterion this change writes cites the proof that exists — a test, a signed-off [manual] check — or stays [unverified] in a spec that declares `Implementation: planned — <why>` (`doctrina coverage`).

## Open questions

<!-- List unresolved decisions. Empty if none. -->

<!-- doctrina:applied-deltas specs/base-de-conhecimento/delta.md=6112568d,a594f893,86bd9669,00593181,d90b5a5b specs/modo-agente/delta.md=a0fd65a4,67ad7021,e0bca416,d90b5a5b specs/navegador/delta.md=be51335b,41fdcc34,421b89b6,8e2205c2,09b16c6f,502b29c5,f5b236f6,3d611a5c,74a26ef4,efa15317,cbe13754,86985101,2f21504f,0984e184,d90b5a5b specs/perfil/delta.md=51b1d2ed,fbea1553,d90b5a5b specs/ponte-ide/delta.md=a2119bcb,83e96c4c,d90b5a5b specs/testes/delta.md=e5199152,1c1ddf13,4d808960,93edc201,02e3203d,9cd7c523,ad88113b,f8f14209,cf679a54,16c87ae3,737617bb,ea09f0a7,c442d406,d90b5a5b -->
