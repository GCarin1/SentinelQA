# Change 0075-refinamento-de-design-da-auditoria — Refinamento de design da auditoria

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product
- **Affects specs:** navegador, testes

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

Refinar o design a partir da auditoria

## What

- Em Testes, a ação principal fica sempre à direita da primeira linha, e busca e filtros vêm abaixo. Em janelas menores, o nome do teste ganha a largura de Funcionalidade e Bugs.
- Iniciar agente e o botão que recolhe o painel ficam sempre à vista.
- A página que não abre explica o motivo no lugar do site, e o carregamento aparece sob o endereço.
- Um erro já visto não segue para outra página, excluir um teste confirma, e o foco vai ao vizinho.
- Nas Configurações, a escolha da IA vem antes de gastos e IDE. Em Versões, o texto sugerido vale quando o campo fica vazio. Em Fluxos, Desfazer passa a se chamar Separar em passos.

## Scope boundaries

- As cores dos gráficos de Observabilidade ficam: foram escolhidas para quem não distingue verde de vermelho.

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

<!-- doctrina:applied-deltas specs/navegador/delta.md=bcf20ebc,2e4c8d38,d90b5a5b specs/testes/delta.md=2e3646cf,81fcd347,c6080161,e9a80151,d90b5a5b -->
