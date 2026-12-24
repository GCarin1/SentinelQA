# Dossier — 0091-codigo-exportado-fiel-e-melhorias-de-uso

**Código exportado fiel e melhorias de uso** · lane product

**Why.** Código Playwright igual ao aplicativo, gravação do projeto protegida contra fechamento à força, opção vazia em listas, busca por pasta, busca das configurações, Configurar no aviso do Jira, Abrir o teste no resumo do agente e Pedir ao agente nas regras sem teste

## What changed

- exportacao: Quando um envio falha porque o destino não está configurado, o sistema deve oferecer no aviso o caminho para configurá-lo.
- modo-agente: Quando o agente termina com testes salvos, o sistema deve oferecer abri-los no resumo da execução.
- modo-agente: Quando uma regra de documento não tem teste, o sistema deve permitir levar o pedido pronto ao agente, com a regra escrita.
- perfil: Quando o usuário busca nas Configurações algo que se escolhe em outra página, o sistema deve dizer onde fica e levar até lá.
- projeto-de-testes: Quando o aplicativo é fechado à força durante uma gravação, o sistema deve completar ou descartar a gravação inteira na próxima abertura do projeto.
- projeto-de-testes: Quando o usuário abre um projeto gerado por uma versão anterior, o sistema deve atualizar o código gerado e manter o que foi alterado à mão.
- testes: Quando um teste é exportado como código, o sistema deve conferir textos, valores e opções de lista do mesmo jeito que o aplicativo confere.
- testes: Quando a gravação escolhe a opção sem texto de uma lista, o sistema deve guardar e repetir essa escolha.
- testes: Quando o usuário busca testes, o sistema deve achar os que têm todas as palavras no nome, na funcionalidade, na pasta ou nas etiquetas, em qualquer ordem.

## How it is known to work

- exportacao: o aviso do Jira sem configuração leva às Configurações — `test/e2e-bugs.test.ts`
- modo-agente: a regra sem teste vira o pedido ao agente — `test/e2e-quality.test.ts`
- modo-agente: o resumo abre o teste salvo — `test/e2e-agent.test.ts`
- perfil: a busca acha o que fica em outra página — `test/e2e-settings.test.ts`
- projeto-de-testes: uma gravação interrompida é completada ou descartada, e nada fora da pasta é tocado — `test/project-files.test.ts`
- projeto-de-testes: o código de uma versão anterior é atualizado ao abrir, menos o alterado à mão — `test/project-store.test.ts`
- testes: o código exportado e o aplicativo dão o mesmo resultado nas mesmas páginas — `test/exported-code.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Código exportado com as conferências do aplicativo | `npx vitest run test/exported-code.test.ts test/methods.test.ts test/steps.test.ts` | 1 |
| 2. Gravação interrompida e atualização do código ao abrir | `npx vitest run test/project-files.test.ts test/project-store.test.ts` | 1 |
| 3. Atalhos de uso nas telas | `npx tsc --noEmit` | 1 |

## Scope

- src/shared/page-code.ts
- src/shared/steps.ts
- src/shared/project-code.ts
- src/main/exporter.ts
- src/main/profile.ts
- test/exported-code.test.ts
- src/main/project-files.ts
- src/main/projects.ts
- test/project-files.test.ts
- test/project-store.test.ts
- src/renderer/src/SettingsPage.tsx
- src/renderer/src/TestsPage.tsx
- src/renderer/src/BugDetail.tsx
- src/renderer/src/AgentPanel.tsx
- src/renderer/src/CoveragePage.tsx
- test/e2e-settings.test.ts
- src/renderer/src/BugsPage.tsx — added: ligam as telas e a opção vazia

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
