# ADR 0016 — Emulador oficial do Google baixado sob demanda

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** `src/main/android/emulator.ts`, `src/main/android/package.ts`
- **Landed:** —

<!--
A light ADR (`doctrina decision new --light`): a decision small enough that
an alternatives list and a long consequences section would be ceremony. It
is still an ADR — numbered, immutable once accepted, superseded rather than
edited. Cite its Evidence in backticks once it is implemented, or write
"n/a — <why>".
-->

## Context

O dono do produto pediu um emulador dentro do SentinelQA, para testar aplicativos sem um celular por perto. O emulador do Google e o Android somam 2,2 GB de download, e a licença do Android SDK não permite que outro produto os redistribua.

## Decision

O SentinelQA não leva o emulador no instalador. A pessoa pede o download, feito do endereço do Google em versões fixas, conferidas por SHA256. O Android é o 13 com serviços do Google e sem a loja, porque essa edição dá acesso de administrador, necessário para ver as chamadas de API sem mudar o APK.

O emulador roda sem janela, com uma porta própria, e aparece na página Aplicativo como qualquer celular. Tudo fica em uma pasta local do usuário, fora da que o Windows de uma empresa copia pela rede.

## Consequences

- O instalador continua pequeno, e a licença é aceita por quem baixa.
- Exige 15 GB livres e a virtualização do Windows, que só um administrador liga. A conferência acontece antes do arquivo maior.
- Aplicativos feitos só para processador ARM podem não instalar. Os que exigem a loja do Google não funcionam.
- Atualizar o Android do emulador é uma nova versão do SentinelQA, e pede outro download.
