# ADR 0007 — Motor de automação sobre navegadores selecionáveis

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** GCarin1 (dono do produto)
- **Supersedes:** 0006
- **Superseded by:** —
- **Evidence:** `src/main/browsers/port.ts`, `src/main/browsers/external.ts`, `src/main/driver.ts`
- **Landed:** —

## Context

O dono quer escolher o navegador e coordenar mais de um agente ao mesmo tempo, em navegadores e telas diferentes, e sugeriu o Playwright MCP para a navegação. A ADR 0006 prendia tudo ao navegador embutido, que só atende uma execução por vez.

## Decision

O motor de automação fala com uma interface de navegador, com duas implementações: o navegador embutido e os externos (Chrome, Edge, Firefox e WebKit), controlados pela biblioteca playwright-core, a mesma base do Playwright MCP. Cada agente externo tem janela, sessão e viewport próprios. O navegador embutido continua com uma execução por vez. Os passos estruturados continuam sendo a origem do Gherkin e do código Playwright.

## Alternatives considered

1. Entregar o Playwright MCP ao CLI da IA: as ações não passariam pelo registro de passos, pelo mascaramento nem pelo limite de servidores, e só serviria a conexões que aceitam MCP.
2. Várias abas no navegador embutido: não atende navegadores diferentes.

## Consequences

**Positive**

- Execuções em paralelo e o mesmo teste em navegadores diferentes.
- Funciona com qualquer conexão de IA.

**Negative**

- Firefox e WebKit exigem um download à parte.
- O navegador externo começa sem o login feito no embutido.
