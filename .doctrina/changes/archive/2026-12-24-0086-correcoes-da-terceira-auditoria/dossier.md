# Dossier — 0086-correcoes-da-terceira-auditoria

**Correções da terceira auditoria** · lane product

**Why.** Corrigir os defeitos encontrados na terceira auditoria

## What changed

- base-de-conhecimento: Quando o usuário importa um documento com o nome de outro e conteúdo diferente, o sistema deve perguntar se troca o antigo ou mantém os dois.
- modo-agente: O sistema não deve tratar como servidor do pedido um endereço de e-mail, uma frase sem espaço depois do ponto ou o nome de um arquivo.
- modo-agente: Quando o usuário orienta ou pede para concluir na última rodada, o sistema deve dar mais uma rodada ao agente.
- modo-agente: Quando o agente já está concluindo, o sistema deve recusar uma nova orientação e informar o motivo.
- modo-agente: Quando a IDE pede para encerrar com uma orientação ainda não lida, o sistema deve devolver a orientação e manter o navegador aberto.
- testes: O sistema não deve salvar nem executar uma linha de exemplo que deixa uma conferência sem texto.
- testes: Quando o usuário arrasta com o mouse, dá um duplo clique ou aciona um item que só aparece com o mouse em cima durante a gravação, o sistema deve avisar que a ação não é gravada.

## How it is known to work

- base-de-conhecimento: Reimportar o mesmo texto não duplica, a versão nova pergunta antes de trocar e um arquivo vazio é recusado — `test/e2e-ui.test.ts`
- modo-agente: Um endereço sem http ou com barras duplas não leva o agente a outro servidor, e um e-mail no pedido não troca o site em teste — `test/e2e-agent-orders.test.ts`
- modo-agente: Orientação e conclusão na última rodada são atendidas, e um agente interrompido durante a abertura termina — `test/e2e-agent-orders.test.ts`
- testes: A linha de exemplo vazia é recusada ao salvar e ao executar, dizendo a linha e a coluna — `test/data.test.ts`
- testes: O controle deslizante repete o valor gravado, e as ações que não são gravadas avisam — `test/e2e-record-gaps.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Agente: endereços, orientações, conclusão e interrupção | `npm run build && xvfb-run -a npx vitest run test/reuse.test.ts test/e2e-agent-orders.test.ts` | 1 |
| 2. Gravação e exemplos | `npm run build && xvfb-run -a npx vitest run test/data.test.ts test/e2e-record-gaps.test.ts` | 1 |
| 3. Documentos, cobertura, observabilidade e atualização | `npm run build && xvfb-run -a npx vitest run test/coverage.test.ts test/openapi.test.ts test/update-race.test.ts test/e2e-ui.test.ts` | 1 |

## Scope

- src/main/automation.ts
- src/main/browsers/port.ts
- src/main/browsers/embedded.ts
- src/main/browsers/external.ts
- src/main/ide/tools.ts
- src/renderer/src/AgentPanel.tsx
- test/reuse.test.ts
- test/e2e-agent-orders.test.ts
- src/main/recorder-script.ts
- src/shared/recording.ts
- src/shared/data.ts
- src/renderer/src/debugging.ts
- test/data.test.ts
- test/e2e-record-gaps.test.ts
- src/shared/coverage.ts
- src/shared/openapi.ts
- src/main/index.ts
- src/main/updater.ts
- src/renderer/src/CoveragePage.tsx
- src/renderer/src/KnowledgePage.tsx
- src/renderer/src/repeated-docs.ts
- src/renderer/src/ObservabilityPage.tsx
- test/coverage.test.ts
- test/openapi.test.ts
- test/update-race.test.ts
- test/e2e-ui.test.ts
- test/storage.test.ts
- README.md
- src/main/android/emulator.ts — added: Correções dos achados da auditoria, da revisão e do testador
- src/renderer/src/styles/base.css — added: Correções dos achados da auditoria, da revisão e do testador
- src/shared/mask-fields.ts — added: Correções dos achados da auditoria, da revisão e do testador
- src/shared/personal-numbers.ts — added: Correções dos achados da auditoria, da revisão e do testador

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
