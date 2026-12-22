# ADR 0001 — Aplicativo desktop em Electron com TypeScript

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** —
- **Superseded by:** —
- **Evidence:** n/a — decisão de projeto, anterior ao código
- **Landed:** —

## Context

O navegador embutido precisa de viewport, inspeção de elementos, rede e console. O dono pediu a opção mais eficiente, sem exigir Python, e build só para Windows.

## Decision

Usar Electron com TypeScript em todo o código e React na interface. O site testado roda em uma view isolada, sem acesso às APIs do aplicativo, e é controlado pelo protocolo DevTools. Um único repositório e um único processo de build.

## Alternatives considered

1. Electron com núcleo em Python: exige empacotar dois runtimes e manter uma ponte entre eles.
2. Tauri: usa o WebView do sistema e dá menos controle sobre o protocolo DevTools.
3. Aplicação web com extensão de navegador: não acessa CLIs nem arquivos locais sem um componente extra.

## Consequences

**Positive**

- Controle completo do navegador com uma só linguagem.
- Playwright, MCP e atualização automática têm bibliotecas em TypeScript.

**Negative**

- Instalador maior que o de uma aplicação nativa.
