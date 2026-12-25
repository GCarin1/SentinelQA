# Dossier — 0096-enviar-arquivo-gerado-passo

**Enviar um arquivo gerado em um passo de teste, gravado ao navegar** · lane product

**Why.** Enviar um arquivo gerado em um passo de teste, gravado ao navegar

## What changed

- testes: Quando um passo envia um arquivo, o sistema deve gerar o arquivo com o nome e o tamanho pedidos e entregá-lo ao campo de arquivo ligado ao elemento.
- testes: Quando a pessoa escolhe um arquivo durante a gravação, o sistema deve gravar o envio com o nome e o tamanho dele e avisar que o conteúdo não foi copiado.
- testes: O sistema não deve guardar no teste o conteúdo do arquivo que a pessoa escolheu.

## How it is known to work

- testes: O arquivo gerado tem o nome, o tipo e o tamanho pedidos, e um nome com caminho é recusado — `test/test-file.test.ts`
- testes: O envio é gravado e se repete no embutido e no Chrome, com o campo escondido — `test/e2e-record-gaps.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Gerar, enviar e gravar o arquivo | `npx vitest run test/test-file.test.ts test/recording.test.ts` | 1 |
| 2. Oferecer o passo no editor, no agente, na IDE e no código exportado | `npx vitest run test/automation-code.test.ts test/budget.test.ts` | 1 |

## Scope

- src/shared/test-file.ts
- src/main/browsers/upload.ts
- src/main/driver.ts
- src/main/recorder-script.ts
- src/renderer/src/StepFields.tsx
- src/main/agents/protocol.ts
- src/shared/automation-code.ts
- src/main/support

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
