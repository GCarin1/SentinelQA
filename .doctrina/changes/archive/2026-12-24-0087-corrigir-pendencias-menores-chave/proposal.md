# Change 0087-corrigir-pendencias-menores-chave — Corrigir as pendências menores: chave do cofre com barra no nome, exclusão em grupo inteira ou nada, agendamento que coincide com outro, nome do fluxo ao renomear sem salvar, altura sem largura na IDE, marcador da barra lateral ao abrir projeto, compactação do banco sem travar, campos de mascaramento importados além do limite, severidade do relato vindo de Tags e foco do teclado ao salvar

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** chore (confident; signals: renomear)
- **Affects specs:** testes, projeto-de-testes, perfil, ponte-ide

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

Corrigir as pendências menores: chave do cofre com barra no nome, exclusão em grupo inteira ou nada, agendamento que coincide com outro, nome do fluxo ao renomear sem salvar, altura sem largura na IDE, marcador da barra lateral ao abrir projeto, compactação do banco sem travar, campos de mascaramento importados além do limite, severidade do relato vindo de Tags e foco do teclado ao salvar

## What

- Agendamento espera os testes em andamento; exclusão em grupo em uma transação só; aviso ao sair de um nome não salvo.
- Chave das senhas sem ambiguidade, com leitura e troca da chave antiga.
- Aviso dos campos de mascaramento que não couberam, foco mantido ao salvar, marcador da barra lateral, erro claro na IDE, severidade do modelo no relato de uma tag e lista de indicadores com marcação válida.

## Scope boundaries

- A compactação do banco continua como está: medida com 90 MB, levou 0,15 s.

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

<!-- doctrina:applied-deltas specs/perfil/delta.md=fd8a0100,89b72754,d830313f,e7c38c12 specs/ponte-ide/delta.md=e361b18d,c9ef918d,e7c38c12 specs/projeto-de-testes/delta.md=ec56eea4,0b025e4e,e7c38c12 specs/testes/delta.md=f67a4eaf,0ac89f96,4c06ddd6,acc3aa5e,23dba596,6131025a,d90b5a5b -->
