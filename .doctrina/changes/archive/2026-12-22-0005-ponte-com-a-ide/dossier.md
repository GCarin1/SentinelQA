# Dossier — 0005-ponte-com-a-ide

**Ponte com a IDE** · lane product

**Why.** Ponte com a IDE: servidor MCP local com navegador, bugs e testes, fila de tarefas e conexão com um clique em Cursor, VS Code e Claude Code

## What changed

- ponte-ide: Quando a IDE abre um navegador, o sistema deve mostrá-lo entre os agentes e permitir que o usuário oriente ou interrompa.
- ponte-ide: Quando a IDE se desconecta com uma tarefa em andamento, o sistema deve devolver a tarefa à fila e fechar o navegador dela.
- ponte-ide: O sistema não deve alterar a configuração de uma IDE quando não consegue interpretar o arquivo.
- ponte-ide: O sistema não deve aceitar no canal local quem não apresenta o segredo da execução atual.

## How it is known to work

- ponte-ide: O servidor iniciado pela configuração gravada abre o sistema, salva um teste e o reexecuta — `test/e2e-ide.test.ts`
- ponte-ide: O navegador da IDE pode ser interrompido no aplicativo, e a tarefa volta para a fila quando a IDE fecha — `test/e2e-ide.test.ts`
- ponte-ide: Um arquivo com comentários ou formato desconhecido fica como estava — `test/ide.test.ts`
- ponte-ide: O canal local recusa quem não tem o segredo — `test/ide.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Servidor MCP e canal local autenticado | `npm run typecheck` | 1 |
| 2. Fila de tarefas, conexão com as IDEs e página IDE | `npx vitest run test/ide.test.ts` | 1 |
| 3. Prova de ponta a ponta com a configuração gravada pela interface | `npm run build` | 1 |

## Scope

- src/bridge/**
- src/main/ide/**
- src/shared/ide.ts
- src/main/automation.ts
- src/main/store.ts
- src/main/index.ts
- src/preload/index.ts
- src/renderer/src/**
- test/e2e-ide.test.ts
- test/app.ts
- README.md
- electron.vite.config.ts — added: Prova e empacotamento da ponte
- test/ide.test.ts — added: Prova e empacotamento da ponte
- test/mcp-client.ts — added: Prova e empacotamento da ponte
- test/system.ts — added: Prova e empacotamento da ponte

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
