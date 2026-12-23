# Change 0068-tags-do-google-analytics-na-web-e-no-aplicativo — Tags do Google Analytics na web e no aplicativo

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product
- **Affects specs:** navegador, aplicativo-android, testes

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

Conferir o tagueamento do Google Analytics na web e no aplicativo Android: ver os eventos enviados, os parâmetros e o que falta em relação ao esperado

## What

- **Web:** aba **Tags** ao lado de Rede, com os eventos do Google Analytics 4 que a página enviou: nome, parâmetros, itens, consentimento e o ID de medição. Inclui o envio agrupado e o servidor de tags próprio.
- **Aplicativo:** os eventos do Firebase Analytics pelo registro de depuração oficial do Android, sem certificado nem mudança no APK. Funciona em celular e emulador.
- **Conferência em teste:** um passo que espera um evento com os parâmetros informados, na web e no aplicativo, sem IA.
- Evento que falta ou veio errado vira relato de bug.

## Scope boundaries

- Só leitura: nada é enviado, alterado ou bloqueado no Analytics.
- Sem acesso à conta do Google Analytics nem ao GTM.
- Os eventos ficam na memória, e os valores passam pelo mascaramento ao sair do aplicativo.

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

<!-- doctrina:applied-deltas specs/aplicativo-android/delta.md=014ebe00,b9297c90,d6d326e0,19b681a1,d90b5a5b specs/navegador/delta.md=9b2db61d,fdb16044,981a9b4e,7d1d2d46,d90b5a5b specs/testes/delta.md=78e6132f,77edcaca,b31dbe66,d90b5a5b -->
