# Dossier — 0084-modelo-do-relato-e-regras-de-mascaramento

**Modelo do relato e regras de mascaramento** · lane product

**Why.** Definir o modelo do relato de bug, com campos obrigatórios, severidade padrão e formato do título, e regras próprias de mascaramento

## What changed

- captura-de-bugs: O sistema deve permitir que o usuário defina um modelo de relato com a severidade inicial, as seções obrigatórias e o começo do título.
- captura-de-bugs: O sistema deve permitir que o usuário informe outros nomes de campo a mascarar e mostrar o efeito em um texto de teste antes de salvar.
- captura-de-bugs: Quando um relato novo é aberto, o sistema deve preencher a severidade e o começo do título pelo modelo, sem repetir o que o título já tem.
- captura-de-bugs: Quando o usuário salva um relato novo sem uma seção obrigatória, o sistema deve recusar, dizer o que falta e manter o que foi escrito.
- captura-de-bugs: Quando a IA cria um bug sem uma seção obrigatória a pedido do usuário, o sistema deve manter o texto no formulário para ser completado, sem salvar.
- captura-de-bugs: Quando o agente ou a IDE relata um bug sem uma seção obrigatória, o sistema deve salvar o bug e indicar o que falta.
- captura-de-bugs: Enquanto o mascaramento está ativo, o sistema deve ocultar também o valor dos campos informados pelo usuário, sem diferenciar maiúsculas, acentos, traços e espaços.
- captura-de-bugs: Enquanto o mascaramento está ativo, o sistema deve ocultar números de cartão de 13 a 19 dígitos com dígito verificador válido, também sem espaços, e celulares brasileiros com DDD.
- captura-de-bugs: O sistema não deve trocar os campos mascarados deste computador ao importar um perfil, só acrescentar os que faltam.
- captura-de-bugs: O sistema não deve alterar bugs já salvos quando o modelo muda.

## How it is known to work

- captura-de-bugs: O modelo preenche severidade e título, e o relato incompleto é recusado sem perder o texto — `test/e2e-bug-template.test.ts`
- captura-de-bugs: Criar com IA incompleto não salva, e o bug do agente e da IDE é salvo com a indicação do que falta — `test/e2e-bug-template.test.ts`
- captura-de-bugs: Os campos informados são cobertos em JSON, formulário, XML, endereço, cabeçalho e texto livre, no pedido à IA, na exportação e na ponte da IDE — `test/mask-fields.test.ts`
- captura-de-bugs: Cartão sem espaços e celular com DDD são cobertos, e um número de pedido com o mesmo tamanho continua legível — `test/mask-fields.test.ts`
- captura-de-bugs: O texto de teste usa a mesma função do envio, e importar um perfil só acrescenta campos — `test/mask-fields.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Modelo do relato no formulário, na IA, no agente e na IDE | `npm run build && xvfb-run -a npx vitest run test/bug-template.test.ts test/e2e-bug-template.test.ts` | 1 |
| 2. Campos próprios, cartão sem espaços e celular no mascaramento, nos dois processos | `npx vitest run test/mask-fields.test.ts test/report.test.ts` | 1 |

## Scope

- src/shared/bug-template.ts
- src/shared/preferences.ts
- src/shared/types.ts
- src/shared/test-bug.ts
- src/main/index.ts
- src/main/store.ts
- src/main/automation.ts
- src/main/agents/organize.ts
- src/main/ide/tools.ts
- src/renderer/src/BugForm.tsx
- src/renderer/src/BugDetail.tsx
- src/renderer/src/ReportPanel.tsx
- src/renderer/src/SettingsPage.tsx
- src/renderer/src/unsaved.ts
- src/renderer/src/settings/BugTemplateBlock.tsx
- src/renderer/src/styles/telas.css
- README.md
- test/e2e-bug-template.test.ts
- test/bug-template.test.ts
- src/shared/mask.ts
- src/shared/markdown.ts
- src/shared/report.ts
- src/shared/network.ts
- src/main/profile.ts
- src/renderer/src/App.tsx
- src/renderer/src/settings/MaskBlock.tsx
- test/mask-fields.test.ts

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-24 (Risk: high) — captura-de-bugs

## Cost

- not measured
