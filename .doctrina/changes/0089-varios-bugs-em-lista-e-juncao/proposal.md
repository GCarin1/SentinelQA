# Change 0089-varios-bugs-em-lista-e-juncao — Vários bugs em lista e junção

- **Status:** proposed
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** product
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

Marcar vários bugs em uma lista enquanto navega, salvar como vários bugs ou um só, e juntar bugs já existentes

## What

- Uma lista de inconsistências no Navegador: a pessoa liga Marcar vários, clica nos elementos, e cada clique vira um item com captura e dados técnicos. No fim ela cria um bug por item ou um bug só com todos. Na página Bugs, a seleção de vários ganha Juntar em um, com a escolha do principal, e o detalhe ganha Separar para desfazer. O bug passa a ter itens adicionais, e um bug de versão anterior continua igual.
- Aviso de bug parecido: ao salvar um relato, o sistema mostra até três bugs ainda abertos que falam da mesma chamada, do mesmo elemento ou com título muito próximo, e a pessoa escolhe salvar assim mesmo, abrir o existente ou juntar nele. A comparação é feita no computador, sem IA.
- Fechar um relato com texto escrito pergunta antes de descartar, no Navegador, no Aplicativo e na página Testes.

## Scope boundaries

- Não muda como o agente e a IDE relatam bugs, não junta itens já criados no Jira ou no Businessmap (os endereços deles ficam no bug principal) e só avisa sobre um bug parecido: não junta nem deixa de salvar sozinho.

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
