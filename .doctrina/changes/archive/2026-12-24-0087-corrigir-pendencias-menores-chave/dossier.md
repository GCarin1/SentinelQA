# Dossier — 0087-corrigir-pendencias-menores-chave

**Corrigir as pendências menores: chave do cofre com barra no nome, exclusão em grupo inteira ou nada, agendamento que coincide com outro, nome do fluxo ao renomear sem salvar, altura sem largura na IDE, marcador da barra lateral ao abrir projeto, compactação do banco sem travar, campos de mascaramento importados além do limite, severidade do relato vindo de Tags e foco do teclado ao salvar** · lane chore

**Why.** Corrigir as pendências menores: chave do cofre com barra no nome, exclusão em grupo inteira ou nada, agendamento que coincide com outro, nome do fluxo ao renomear sem salvar, altura sem largura na IDE, marcador da barra lateral ao abrir projeto, compactação do banco sem travar, campos de mascaramento importados além do limite, severidade do relato vindo de Tags e foco do teclado ao salvar

## What changed

- perfil: Quando um perfil importado traz mais campos para mascarar do que cabem na lista, o sistema deve informar quantos ficaram de fora.
- ponte-ide: O sistema não deve abrir uma sessão pela IDE com só uma das medidas do viewport.
- projeto-de-testes: O sistema não deve trocar a senha de dois dados cujos nomes ou ambientes têm barra.
- testes: Quando chega o horário agendado e há outros testes em execução, o sistema deve esperar que terminem e então executar uma vez.
- testes: Quando o usuário sai de uma mudança de nome não salva, o sistema deve perguntar antes de descartá-la.
- testes: O sistema não deve excluir só uma parte dos testes selecionados quando um deles não pode ser excluído.

## How it is known to work

- perfil: A importação conta os campos para mascarar que não couberam — `test/mask-fields.test.ts`
- perfil: Depois de salvar pelo teclado, o foco continua no botão — `test/e2e-agent-limits.test.ts`
- ponte-ide: Altura sem largura devolve um erro que diz o que falta — `test/e2e-agent-limits.test.ts`
- projeto-de-testes: Senhas de nomes com barra não se misturam, e as gravadas por versões anteriores continuam lidas — `test/storage.test.ts`
- testes: Um agendamento que coincide com testes em andamento roda uma vez depois deles — `test/schedule.test.ts`
- testes: A exclusão em grupo tira todos os testes ou nenhum — `test/storage.test.ts`
- testes: Sair com um nome novo não salvo pede confirmação — `test/e2e-forms.test.ts`

| Task | Proven by | Runs |
|---|---|---|
| 1. Senhas, exclusão em grupo e agendamento | `npx vitest run test/storage.test.ts test/schedule.test.ts` | 1 |
| 2. Perfil e IDE | `npx vitest run test/mask-fields.test.ts` | 1 |
| 3. Telas | `npm run build && xvfb-run -a npx vitest run test/e2e-forms.test.ts test/e2e-tags.test.ts` | 1 |

## Scope

- src/main/project-files.ts
- src/main/storage.ts
- src/shared/storage.ts
- src/main/store.ts
- src/main/index.ts
- src/main/scheduler.ts
- src/main/automation.ts
- test/storage.test.ts
- test/schedule.test.ts
- src/shared/mask-fields.ts
- src/main/profile.ts
- src/shared/types.ts
- src/shared/ide.ts
- src/main/ide/tools.ts
- test/mask-fields.test.ts
- src/renderer/src
- test/e2e-forms.test.ts
- test/e2e-agent-limits.test.ts
- test/e2e-project.test.ts
- test/e2e-tags.test.ts

## Who authorised it

- no approval was required (no Risk: high capability)

## Cost

- not measured
