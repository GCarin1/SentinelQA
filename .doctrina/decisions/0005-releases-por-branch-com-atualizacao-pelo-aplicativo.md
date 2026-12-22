# ADR 0005 — Releases por branch com atualização pelo aplicativo

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** n/a — decisão de projeto, anterior ao código
- **Landed:** —

## Context

A main recebe só o que está pronto, a develop publica a versão de teste e o Actions é reservado à release. O usuário quer atualizar sem ir ao GitHub, e o repositório é público.

## Decision

O trabalho segue da branch de trabalho para a develop e depois para a main. Um push com versão na develop publica vX.Y.Z-beta.N como pré-release, e na main publica vX.Y.Z. A versão e as notas saem dos commits no padrão Conventional Commits. Cada release leva o instalador NSIS, os metadados de atualização e SHA256SUMS.txt. O aplicativo consulta as releases com electron-updater no canal instalado.

## Alternatives considered

1. Release manual: contraria o pedido de automação.
2. Servidor de atualização próprio: custo sem ganho para um repositório público.

## Consequences

**Positive**

- Atualização sem token embutido no aplicativo.
- Os canais estável e beta ficam separados.

**Negative**

- Sem assinatura digital, o Windows pode exibir um alerta na instalação.
