# Dossier — 0082-cor-do-ambiente-metas-e-estilo-do-gherkin

**Cor do ambiente, metas e estilo do Gherkin** · lane product

**Why.** Escolher uma cor por ambiente, as metas de qualidade e o estilo do Gherkin

## What changed

- testes: O sistema deve permitir que o usuário dê uma cor a cada ambiente e mostrá-la, com o nome dele, no Navegador, em Testes e no agente.
- testes: O sistema deve permitir que o usuário defina metas de aprovação e de testes instáveis e compará-las com o resultado na Observabilidade.
- testes: O sistema deve permitir que o usuário escolha o idioma das palavras-chave do Gherkin, as etiquetas de um teste novo e a regra do nome.
- testes: Enquanto um teste está em execução, o sistema deve mostrar o ambiente com que ele começou.
- testes: Quando o usuário troca o idioma com um projeto aberto, o sistema deve pedir confirmação antes de regravar os arquivos.
- testes: O sistema não deve arredondar um resultado para cima ao compará-lo com a meta.
- testes: O sistema não deve criar arquivos em um projeto que não usa essas opções.

## How it is known to work

- testes: A cor aparece com o nome do ambiente no Navegador, em Testes e no agente — `test/e2e-project-style.test.ts`
- testes: A meta compara o valor real e leva aos testes instáveis — `test/e2e-project-style.test.ts`
- testes: Trocar o idioma pergunta antes, muda só as palavras-chave e pode ser desfeito — `test/project-style.test.ts`
- testes: As opções vão com a pasta e sobrevivem à junção de versões — `test/project-style.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Cor do ambiente, metas e estilo do Gherkin | `npm run build && xvfb-run -a npx vitest run test/project-style.test.ts test/e2e-project-style.test.ts` | 1 |

## Scope

- README.md
- src/main/agents/protocol.ts
- src/main/automation.ts
- src/main/exporter.ts
- src/main/ide/tools.ts
- src/main/index.ts
- src/main/profile.ts
- src/main/project-files.ts
- src/main/project.ts
- src/main/projects.ts
- src/main/recorder.ts
- src/main/store.ts
- src/main/versions-merge.ts
- src/main/versions.ts
- src/renderer/src/AgentGrid.tsx
- src/renderer/src/App.tsx
- src/renderer/src/AppPage.tsx
- src/renderer/src/BrowserPage.tsx
- src/renderer/src/DataPage.tsx
- src/renderer/src/EnvironmentBand.tsx
- src/renderer/src/FlowsPage.tsx
- src/renderer/src/NewTestFields.tsx
- src/renderer/src/ObservabilityPage.tsx
- src/renderer/src/RecordPanel.tsx
- src/renderer/src/TestBuilder.tsx
- src/renderer/src/TestDetail.tsx
- src/renderer/src/TestDraftPanel.tsx
- src/renderer/src/TestsPage.tsx
- src/renderer/src/VersionChoice.tsx
- src/renderer/src/building.ts
- src/renderer/src/settings/GoalsBlock.tsx
- src/renderer/src/settings/StyleBlock.tsx
- src/renderer/src/styles/telas.css
- src/renderer/src/ui/Gherkin.tsx
- src/renderer/src/unsaved.ts
- src/shared/changes.ts
- src/shared/environments.ts
- src/shared/goals.ts
- src/shared/project.ts
- src/shared/report.ts
- src/shared/steps.ts
- src/shared/themes.ts
- src/shared/types.ts
- test/e2e-project-style.test.ts
- test/project-style.test.ts
- test/themes.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
