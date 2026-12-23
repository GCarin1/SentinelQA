# ADR 0019 — Instalador do Apple Silicon gerado no Mac com Intel

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** `.github/workflows/release.yml`, `electron-builder.yml`, `scripts/check-install.mjs`
- **Landed:** —

<!--
Evidence anchors the decision to reality. Once accepted, cite the file(s)
that prove this decision is actually implemented, in backticks, e.g.
"- **Evidence:** `proto/order.proto`, `services/gateway/grpc.ts`".
`doctrina validate` warns when cited evidence is missing on disk (the
decision drifted from the code) or when an accepted ADR cites none. For a
process decision with no code artifact, write "n/a — <why>".

Landed is the non-mutating "this decision is now implemented and verified
here" stamp. Many ADRs are accepted at design time with "Evidence: n/a — no
implementation yet"; once the capability ships, run
"doctrina decision land NNNN `path/to/proof.ts` ..." to record the date and
proof without editing the immutable body. A filled Landed satisfies the
accepted-ADR evidence check.
-->

## Context

O ADR 0017 previa gerar e abrir cada instalador do Mac em uma máquina do mesmo processador antes de publicar. Em 23/12/2026, o GitHub cancelou duas vezes o trabalho do Apple Silicon por falta de máquina livre, e a versão não saiu para nenhum sistema. O dono do produto pediu para não depender dessa fila.

## Decision

Gerar os instaladores de Apple Silicon e de Intel na máquina Mac com Intel. O de Intel continua sendo aberto antes de publicar. No de Apple Silicon são conferidos a assinatura, o processador e a versão, sem abrir. As notas da versão dizem isso. Depois da publicação, a conferência no Apple Silicon continua, se houver máquina, sem reprovar a versão. Isto ajusta só esse ponto do ADR 0017; o resto dele continua valendo.

## Alternatives considered

1. Esperar ou repetir até haver máquina: a versão ficaria presa por tempo indefinido.
2. Publicar sem Apple Silicon: deixaria sem atualização os Macs vendidos desde 2020.

## Consequences

**Positive**

- A falta de máquinas não segura mais a versão dos outros sistemas.

**Negative**

- Uma falha que só aparece ao abrir no Apple Silicon pode chegar a quem usa.

**Neutral**

- Se a fila normalizar, a conferência antes de publicar pode voltar com um ADR novo.
