# Dossier — 0088-corrigir-defeitos-provados-regressao

**Corrigir os defeitos provados na regressão do beta 13: senha no relatório HTML, perfil que não importa, ligação de regras ao renomear documento, passos gravados que o editor recusa, repetição e ordem ao importar perfil, e a dobra Navegador e tela do agente** · lane chore

**Why.** Corrigir os defeitos provados na regressão do beta 13: senha no relatório HTML, perfil que não importa, ligação de regras ao renomear documento, passos gravados que o editor recusa, repetição e ordem ao importar perfil, e a dobra Navegador e tela do agente

## What changed

- base-de-conhecimento: Quando o usuário troca o título de um documento, o sistema deve manter as ligações dos testes com as regras dele.

## How it is known to work

- base-de-conhecimento: Renomear um documento mantém a cobertura das regras — `test/regression.test.ts`
- exportacao: O relatório HTML sai sem a senha escrita em um passo, com o mascaramento ligado ou desligado — `test/regression.test.ts`
- perfil: Um teste com a senha composta por uma coluna de exemplos volta na importação — `test/regression.test.ts`
- perfil: A importação mantém a ordem dos testes e não repete um fluxo igual — `test/regression.test.ts`
- testes: Um teste criado de uma requisição com cabeçalho vazio continua editável — `test/regression.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Dados: relatório, perfil, regras e requisição | `npx vitest run test/regression.test.ts` | 1 |
| 2. Telas | `npm run typecheck` | 1 |

## Scope

- src/shared/report.ts
- src/shared/data.ts
- src/shared/network.ts
- src/main/profile.ts
- src/main/store.ts
- src/main/index.ts
- test/regression.test.ts
- src/renderer/src/AgentPanel.tsx
- src/renderer/src/TestBuilder.tsx
- src/renderer/src/styles/telas.css
- test/e2e-agent-focus.test.ts
- test/e2e-agent-control.test.ts
- test/e2e-audit.test.ts
- test/e2e-parallel.test.ts
- test/e2e-project-style.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
