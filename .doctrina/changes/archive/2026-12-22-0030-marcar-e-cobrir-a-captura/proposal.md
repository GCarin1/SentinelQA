# Change 0030-marcar-e-cobrir-a-captura — Marcar e cobrir a captura

- **Status:** applied
- **Applied:** 2026-12-22
- **Date:** 2026-12-22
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

Marcar e cobrir a captura: no relato de bug, desenhar caixas e setas e cobrir dados sensíveis na imagem antes de salvar, exportar ou enviar

## What

- No relato, antes de salvar, cada captura abre em um editor com caixa, seta e cobertura opaca, com desfazer
- A cobertura é gravada nos pixels: a imagem salva, exportada ou enviada não contém o que foi coberto, e o original não é guardado
- Um bug já salvo pode ter a captura editada do mesmo jeito; a imagem anterior é substituída após confirmação

## Scope boundaries

- Não detecta dados sensíveis sozinho: quem escolhe a área é a pessoa. Não edita vídeo nem texto livre sobre a imagem
- Itens já enviados ao Jira, Businessmap, Obsidian ou Markdown não mudam; o editor avisa quando existem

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

<!-- doctrina:applied-deltas specs/captura-de-bugs/delta.md=aea8678c,2d212360,70b4ba6b,bb5df3a0,f200ac9a,229eabc8,a467fde2,d90b5a5b -->
