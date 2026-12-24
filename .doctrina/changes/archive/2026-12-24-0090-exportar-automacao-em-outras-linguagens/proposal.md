# Change 0090-exportar-automacao-em-outras-linguagens — Exportar automação em outras linguagens

- **Status:** applied
- **Applied:** 2026-12-24
- **Date:** 2026-12-24
- **Owner:**
- **Lane:** product
- **Affects specs:** exportacao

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

Exportar os testes e o projeto em outras linguagens e ferramentas, como Python, Ruby, Cypress, Selenium e Robot Framework

## What

- Um gerador escreve o roteiro em cada linguagem com o nome das ações, e uma pasta de apoio traz a leitura de tela do aplicativo, para o resultado ser o mesmo.
- Uma janela única escolhe a linguagem ao exportar um teste, os selecionados ou os listados, e mostra o que é pulado ou ficou de fora.

## Scope boundaries

- O projeto em pasta continua em TypeScript com Playwright. A exportação é uma cópia: o que mudar nela não volta.
- Comparar tela, acessibilidade, segurança e eventos do Google Analytics só existem no TypeScript; simular API, também no Python com Playwright e no Cypress. Testes de aplicativo Android ficam de fora.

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

- [x] Os cinco projetos rodaram nas ferramentas reais, em Linux: passam os testes certos, falham os quatro feitos para falhar e são pulados os que a ferramenta não faz. O login antes do teste também passou nas cinco.

## Open questions

<!-- List unresolved decisions. Empty if none. -->

<!-- doctrina:applied-deltas specs/exportacao/delta.md=a6980f1d,b9438fa8,53662e9f,ff48670a,530e4651,33290675,b5d15e12,d90b5a5b -->
