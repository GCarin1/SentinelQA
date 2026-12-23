# Change 0057-agente-ia-opera-aplicativo — O agente de IA opera um aplicativo Android no celular conectado e salva testes

- **Status:** applied
- **Applied:** 2026-12-23
- **Date:** 2026-12-23
- **Owner:**
- **Lane:** product
- **Affects specs:** modo-agente, aplicativo-android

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

O agente de IA opera um aplicativo Android no celular conectado e salva testes

## What

- O agente ganha a escolha entre Site e Aplicativo, com o aparelho, o aplicativo e a limpeza de dados por cenário
- A IA lê os elementos da tela do celular e age com os mesmos passos dos testes gravados: abrir, tocar, segurar, preencher, rolar e voltar
- Cada cenário vira um teste que roda no celular sem IA
- O celular fica reservado para o agente, e a pessoa só o usa quando ele a espera

## Scope boundaries

- O relato de bug a partir do aplicativo fica fora: `captura-de-bugs` é de risco alto e pede um plano aprovado. O defeito fica anotado na conversa
- O agente conduzido pela IDE continua só no navegador
- A IA não recebe imagem da tela, só os elementos
- Fora: iPhone, chamadas de API do aplicativo, simulação de falhas e vários celulares ao mesmo tempo
- Sem teste em celular real: só no emulador com Android 9 e no celular simulado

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

<!-- doctrina:applied-deltas specs/aplicativo-android/delta.md=84af2928,0d472bd3,d2293fc5,d0237b12,d90b5a5b specs/modo-agente/delta.md=851b4f8a,bf37564a,c25399f2,0b77df8c,7b800283,e464f6fd,4fee47a1,9434b364,d90b5a5b -->
