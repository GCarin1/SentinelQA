# ADR 0018 — Ligação consentida ao navegador aberto da pessoa

- **Status:** proposed
- **Date:** 2026-12-23
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** n/a — prova feita com Chromium 159 no Linux, anterior ao código
- **Landed:** —

<!--
A light ADR (`doctrina decision new --light`): a decision small enough that
an alternatives list and a long consequences section would be ceremony. It
is still an ADR — numbered, immutable once accepted, superseded rather than
edited. Cite its Evidence in backticks once it is implemented, or write
"n/a — <why>".
-->

## Context

Em um ambiente corporativo restrito, o acesso pode depender do login, do certificado e das extensões do navegador do dia a dia. O Chrome 144 e o Edge aceitam que um programa se ligue ao navegador aberto, com uma opção que a pessoa liga e uma autorização a cada ligação.

## Decision

Ligar ao navegador aberto por esse caminho oficial, com o playwright-core que o aplicativo já usa. A pessoa liga a opção e autoriza; o SentinelQA nunca faz isso por ela, não copia o perfil e não contorna a política RemoteDebuggingAllowed. Ele trabalha só nas abas que abriu e mantém uma ligação até a pessoa desligar ou fechar o aplicativo.

## Consequences

O teste ganha a mesma permissão do uso diário, sem novo login. A autorização do navegador é total, inclusive sobre os cookies: ficar só nas próprias abas é regra do SentinelQA, e não um limite do navegador. O agente age com o login real da pessoa. Com a opção ligada, o navegador mantém uma porta aberta neste computador. Onde a empresa desliga o recurso, ele não funciona.
