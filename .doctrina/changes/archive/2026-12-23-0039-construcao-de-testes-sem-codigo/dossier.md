# Dossier — 0039-construcao-de-testes-sem-codigo

**Construção de testes sem código** · lane product

**Why.** O QA constrói testes automatizados sem código: telas com elementos nomeados, fluxos reutilizáveis, dados e suítes, seguindo as camadas do ISTQB CTAL-TAE e os localizadores recomendados pelo Playwright

## What changed

- testes: O sistema deve guardar as telas do sistema testado com elementos nomeados, e os passos dos testes devem apontar para eles.
- testes: O sistema deve localizar um elemento por papel e nome, rótulo, texto ou identificador de teste, nessa ordem, e usar CSS só quando nenhum deles o identifica sozinho.
- testes: Quando o usuário corrige um elemento de uma tela, o sistema deve aplicar a correção a todos os testes e fluxos que o usam.
- testes: Quando o usuário monta um teste, o sistema deve permitir escolher tela, elemento, ação e valor sem escrever seletor nem código.
- testes: Quando o usuário grava a partir de um passo, o sistema deve inserir as ações gravadas naquele ponto do teste.
- testes: Quando o usuário pede para conferir um elemento, o sistema deve destacá-lo na página aberta ou informar por que não o encontrou, e guardar na tela se ele está estável, frágil ou não achado.
- testes: Quando existem testes sem telas, o sistema deve propor telas e elementos a partir deles e aplicar só o que o usuário confirmar.
- testes: Quando o usuário salva um teste sem nenhuma conferência, o sistema deve avisar que ele não confere nada e permitir salvar.
- testes: Quando o usuário executa ou agenda uma suíte, o sistema deve executar os testes que têm as etiquetas dela.
- testes: O sistema não deve apagar um elemento em uso sem mostrar quais testes e fluxos dependem dele.
- testes: O sistema não deve alterar um teste salvo ao organizar telas sem a confirmação do usuário.

## How it is known to work

- testes: A gravação de um botão com nome gera um localizador por papel e nome, e o código exportado usa getByRole — `test/locators.test.ts`
- testes: Um localizador que encontra mais de um elemento é trocado pelo próximo da ordem ou completado até ser único — `test/locators.test.ts`
- testes: Corrigir um elemento corrige os testes e fluxos que o usam — `test/screens.test.ts`
- testes: Os testes de versões anteriores executam sem conversão, e o perfil leva e traz as telas — `test/profile.test.ts`
- testes: Um teste montado só com escolhas na interface passa na execução — `test/e2e-builder.test.ts`
- testes: Um trecho gravado entra no ponto escolhido do teste — `test/e2e-builder.test.ts`
- testes: Conferir uma tela mostra quais elementos estão estáveis, frágeis e não achados — `test/e2e-builder.test.ts`
- testes: Reordenar passos funciona só com o teclado — `test/e2e-builder.test.ts`
- testes: Excluir um elemento em uso mostra os testes afetados e pede confirmação — `test/e2e-builder.test.ts`
- testes: Uma suíte executa só os testes com as etiquetas dela — `test/e2e-builder.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Localizadores por papel, rótulo e texto na gravação, na execução e no código | `npx vitest run test/locators.test.ts test/data.test.ts test/methods.test.ts` | 1 |
| 2. Telas e elementos guardados, usados pelos testes e propostos a partir dos testes salvos | `npx vitest run test/screens.test.ts test/profile.test.ts` | 1 |
| 3. Construtor em blocos, tela de Telas e elementos, fluxos e suítes na interface, e README | `xvfb-run -a npx vitest run test/e2e-builder.test.ts test/e2e-tests.test.ts test/e2e-qa.test.ts` | 1 |

## Scope

- src/main/**
- src/shared/**
- src/preload/index.ts
- test/**
- src/renderer/src/**
- README.md

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
