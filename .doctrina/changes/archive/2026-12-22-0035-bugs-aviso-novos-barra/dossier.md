# Dossier — 0035-bugs-aviso-novos-barra

**Organização dos bugs e menu do elemento** · lane product

**Why.** Bugs: aviso de novos na barra lateral, seleção e exclusão em grupo, separação por execução, salvar só quando algo mudou, IA escolhida ao organizar e menu do botão direito no elemento com captura só dele e a API que ele aciona

## What changed

- captura-de-bugs: O sistema deve mostrar os bugs em grupos por execução, página, severidade ou data.
- captura-de-bugs: Quando um bug novo é salvo, o sistema deve mostrar na barra lateral a quantidade de bugs ainda não vistos.
- captura-de-bugs: Quando o usuário abre a página Bugs, o sistema deve considerar vistos os bugs novos.
- captura-de-bugs: Quando o usuário exclui os bugs selecionados, o sistema deve informar a quantidade e apagar todos depois de uma confirmação.
- captura-de-bugs: Quando o usuário clica com o botão direito em um elemento, o sistema deve abrir um menu com relatar bug, capturar APIs, copiar seletor, copiar imagem e testar com o agente.
- captura-de-bugs: Quando o usuário relata um bug pelo menu do elemento, o sistema deve guardar só a imagem do elemento, o seletor, o tamanho, a posição e as APIs capturadas dele.
- captura-de-bugs: Quando o usuário pede para capturar as APIs de um elemento, o sistema deve listar as chamadas de API iniciadas até 3 segundos depois do clique do usuário nele.
- captura-de-bugs: Enquanto o texto do bug é igual ao salvo, o sistema deve manter desativado o botão de salvar alterações.
- captura-de-bugs: O sistema não deve clicar no elemento sozinho para descobrir as APIs que ele aciona.

## How it is known to work

- captura-de-bugs: Bugs salvos por uma versão anterior aparecem como vistos, e a origem acompanha o perfil — `test/bug-groups.test.ts`
- captura-de-bugs: O número de bugs novos aparece na barra lateral e some depois que a página Bugs é aberta — `test/e2e-bugs.test.ts`
- captura-de-bugs: Os bugs de uma execução de agente ficam no mesmo grupo — `test/e2e-bugs.test.ts`
- captura-de-bugs: Excluir os bugs selecionados apaga só eles e as imagens deles — `test/e2e-bugs.test.ts`
- captura-de-bugs: Salvar alterações só fica ativo depois de uma mudança — `test/e2e-bugs.test.ts`
- captura-de-bugs: O texto do bug é organizado pela IA escolhida na tela — `test/e2e-bugs.test.ts`
- captura-de-bugs: O bug relatado pelo menu tem uma única imagem, com o tamanho do elemento, e as APIs que o clique acionou — `test/e2e-element-menu.test.ts`
- captura-de-bugs: Sem o clique do usuário, a captura de APIs não aciona o elemento — `test/e2e-element-menu.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Origem, visto e exclusão em grupo no banco, com bugs antigos como vistos | `npx vitest run test/bug-groups.test.ts test/profile.test.ts test/report.test.ts` | 1 |
| 2. Número na barra lateral, grupos, seleção, salvar só com mudança e escolha da IA | `xvfb-run -a npx vitest run test/e2e-bugs.test.ts` | 1 |
| 3. Menu do botão direito, imagem só do elemento, APIs acionadas e README | `xvfb-run -a npx vitest run test/e2e-element-menu.test.ts` | 1 |

## Scope

- src/shared/**
- src/main/**
- src/preload/index.ts
- test/**
- src/renderer/src/**
- src/main/index.ts
- README.md

## Who authorised it

- the plan was approved by a person at a terminal on 2026-12-22 (Risk: high) — captura-de-bugs

## Cost

- not measured
