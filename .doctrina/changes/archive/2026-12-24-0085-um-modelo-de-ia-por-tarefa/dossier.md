# Dossier — 0085-um-modelo-de-ia-por-tarefa

**Um modelo de IA por tarefa** · lane product

**Why.** Escolher um modelo de IA para cada tarefa

## What changed

- conectores-de-agente: O sistema deve permitir que o usuário escolha uma conexão e um modelo para cada tarefa: relatar bug, corrigir teste, criar teste, explorar e só executar.
- conectores-de-agente: Quando uma tarefa não tem escolha própria, o sistema deve usar a conexão e o modelo de sempre.
- conectores-de-agente: Quando o usuário troca a IA na hora de usar, o sistema deve aplicar a troca só àquele pedido.
- conectores-de-agente: Quando a conexão escolhida para uma tarefa não está pronta, o sistema deve informar o motivo e não enviar o pedido.
- conectores-de-agente: O sistema não deve trocar sozinho a conexão ou o modelo escolhido para uma tarefa.
- conectores-de-agente: O sistema não deve trocar a escolha por tarefa ao importar um perfil.

## How it is known to work

- conectores-de-agente: Cada tarefa usa a sua escolha, e a sem escolha usa a de sempre — `test/e2e-task-models.test.ts`
- conectores-de-agente: Trocar a IA em um pedido não muda a preferência — `test/e2e-task-models.test.ts`
- conectores-de-agente: Conexão indisponível e uso só da IDE recusam com o motivo, sem enviar a outra IA — `test/task-models.test.ts`
- conectores-de-agente: O perfil não leva nem troca a escolha por tarefa — `test/task-models.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Escolha por tarefa, com conferência no processo principal | `npx vitest run test/task-models.test.ts` | 1 |
| 2. Listas nas configurações e uso nas telas | `npm run build && xvfb-run -a npx vitest run test/e2e-task-models.test.ts` | 1 |

## Scope

- src/shared/preferences.ts
- src/shared/types.ts
- src/shared/task-models.ts
- src/main/index.ts
- src/main/automation.ts
- src/main/profile.ts
- test/task-models.test.ts
- src/renderer/src/settings/TaskModelsBlock.tsx
- src/renderer/src/SettingsPage.tsx
- src/renderer/src/AiSelect.tsx
- src/renderer/src/AgentPanel.tsx
- src/renderer/src/BugForm.tsx
- src/renderer/src/ReportPanel.tsx
- src/renderer/src/TestDetail.tsx
- src/renderer/src/styles/telas.css
- README.md
- test/e2e-task-models.test.ts

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-24 (Risk: high) — conectores-de-agente

## Cost

- not measured
