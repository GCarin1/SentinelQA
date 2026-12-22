# Dossier — 0036-ide-como-conexao-de-ia

**IDE como conexão de IA** · lane runtime

**Why.** A IDE conectada vira uma opção no seletor de IA de todas as telas, inclusive no modo agente, com a possibilidade de usar só a IDE, sem CLI de terminal, e a página IDE com a fila de tarefas separada deixa de existir

## What changed

- conectores-de-agente: Quando uma IDE está conectada, o sistema deve oferecê-la no seletor de IA de todas as telas, ao lado das outras conexões.
- conectores-de-agente: Quando o usuário envia um pedido à IDE, o sistema deve entregá-lo ao agente dela que está à escuta e usar a resposta como a de qualquer outra conexão.
- conectores-de-agente: Quando nenhum agente da IDE está à escuta, o sistema deve abrir a IDE com o texto que inicia a escuta e manter o pedido em espera até a resposta ou o cancelamento.
- conectores-de-agente: Enquanto a opção de usar só a IDE está ligada, o sistema deve exibir somente as IDEs no seletor e não deve iniciar programas de terminal de outras conexões.
- conectores-de-agente: Quando uma conexão não está pronta, o sistema deve exibi-la desabilitada no seletor com o motivo.
- conectores-de-agente: O sistema não deve enviar um pedido no chat da IDE sem a confirmação do usuário.

## How it is known to work

- conectores-de-agente: O texto de um bug é organizado pela IDE escolhida no seletor — `test/e2e-ide.test.ts`
- conectores-de-agente: Um agente do aplicativo conduz o navegador com as decisões da IDE e salva um teste — `test/e2e-ide.test.ts`
- conectores-de-agente: Um pedido à IDE pode ser cancelado, e a resposta atrasada é descartada — `test/ide-connector.test.ts`
- conectores-de-agente: Com a opção de usar só a IDE, nenhum CLI de assinatura é iniciado — `test/e2e-ide.test.ts`
- ponte-ide: Um bug enviado à IDE volta com título e descrição escritos por ela, para revisão — `test/e2e-ide.test.ts`
- ponte-ide: O navegador da IDE pode ser interrompido no aplicativo, e o pedido volta à espera quando a IDE fecha — `test/e2e-ide.test.ts`
- ponte-ide: Com duas IDEs conectadas, só a escolhida recebe o pedido — `test/e2e-agent-control.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Escuta, resposta, espera e cancelamento de pedidos pela ponte, com a IDE como conexão | `npx vitest run test/ide.test.ts test/ide-connector.test.ts` | 1 |
| 2. IDE no seletor de todas as telas, modo agente pela IDE, Usar só a IDE e fim da página IDE | `xvfb-run -a npx vitest run test/e2e-ide.test.ts test/e2e-agent-control.test.ts` | 1 |

## Scope

- src/main/**
- src/shared/**
- src/bridge/**
- src/preload/index.ts
- test/**
- src/renderer/src/**
- README.md

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-22 (Risk: high) — conectores-de-agente

## Cost

- not measured
