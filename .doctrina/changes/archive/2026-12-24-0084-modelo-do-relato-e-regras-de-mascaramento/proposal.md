# Change 0084-modelo-do-relato-e-regras-de-mascaramento — Modelo do relato e regras de mascaramento

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** product (confident; signals: definir, opens with "definir")
- **Affects specs:** captura-de-bugs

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

Definir o modelo do relato de bug, com campos obrigatórios, severidade padrão e formato do título, e regras próprias de mascaramento

## What

- Modelo do relato em Configurações, Bugs: severidade inicial, seções obrigatórias e começo do título com {ambiente}, {página} e {projeto}. Vem tudo desligado: sem configurar, nada muda.
- Outros campos para mascarar em Configurações, Privacidade: só nomes de campo, um por linha, com um lugar para experimentar. O que já é mascarado hoje continua, e passam a ser cobertos também o cartão escrito sem espaços e o celular com DDD, achados pela terceira auditoria.

## Scope boundaries

- Fora: um campo por seção no formulário, expressão regular nas regras, mudar bugs já salvos e mascarar dentro das imagens.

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

<!-- doctrina:applied-deltas specs/captura-de-bugs/delta.md=a354267b,86f63592,6b67ab32,6c1ab1b0,8f995f94,8bea2148,c23b72bf,c296f2eb,b5255d9f,0711bffb,d146c6ab,f3382324,dd0a3822,4677bc73,96133368,d90b5a5b -->
