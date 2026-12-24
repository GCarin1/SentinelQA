# Change 0074-correcoes-da-auditoria — Correções da auditoria

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product
- **Affects specs:** testes, base-de-conhecimento, modo-agente, aplicativo-android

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

Correções da auditoria: depuração, registro do celular e defeitos achados pelo testador

## What

- Fechar ou atualizar o aplicativo com algo por salvar pede confirmação, e uma especificação em edição também.
- A depuração pode ser encerrada desde o pedido, e libera o celular ou o navegador mesmo que ele ainda esteja abrindo.
- Senhas e tokens no endereço e no corpo de um passo de API saem das exportações, dos fluxos e das mensagens.
- Um clique repetido não cria outro agente, teste ou especificação.
- Textos em UTF-16 e Windows-1252 são importados com os acentos certos.
- A verificação de acessibilidade do aplicativo acusa linhas baixas de lista e aceita o rótulo dentro do campo.
- O registro detalhado do Firebase é desligado ao fim de cada teste de aplicativo.
- Na lista de chamadas do aplicativo, uma chamada abandonada deixa de ficar pendente e os motivos aparecem em português.

## Scope boundaries

- Não muda o que a captura de chamadas lê nem quando ela pode ser ligada.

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

Nenhuma.

<!-- doctrina:applied-deltas specs/aplicativo-android/delta.md=10f4af0d,87670c09,d90b5a5b specs/base-de-conhecimento/delta.md=9dd011be,fdb97755,759aba90,a1b9a01c,d90b5a5b specs/modo-agente/delta.md=1128c7ab,b6a65516,d90b5a5b specs/testes/delta.md=d6cce54a,5e53e0e2,ce0aa21c,e1c42079,fb76a290,ffa39458,d90b5a5b -->
