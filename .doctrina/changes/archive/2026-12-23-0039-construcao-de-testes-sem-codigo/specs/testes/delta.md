# Spec Delta — capability: testes

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/testes/spec.md`

<!--
For ADDED: include the full new spec body below. On apply, the body is
written verbatim to the target path.

For MODIFIED: prefer a fenced `ops` block — on apply the CLI executes it
against the target spec, all ops or none (ADR 0007). The verbs cover
headers, acceptance criteria, AND the EARS requirement bullets, so a
typical delta applies mechanically end to end, and the prose sections
(Purpose, Out of scope, Maturity) take append-section / replace-section.
A MODIFIED delta with no `ops` block prints a manual-merge pointer.

  ```ops
  set-header Implementation: verified — durable adapter (`src/db.ts`)
  bump-version minor
  set-criterion 1: verified
  append-criterion [verified] new signal — verified by `test/x.test.ts`
  append-criterion [unverified] a signal no test proves yet
  append-requirement event: When <trigger>, the system shall <action>.
  replace-requirement ubiquitous 2: The system shall <action>.
  extend-requirement ubiquitous 3: `/v1/export`
  replace-criterion 3: [unverified] the signal, reworded in place
  append-section Out of scope: - refunds to a card
  replace-section Purpose: Takes payments and refunds them.
  ```

Requirement sections: ubiquitous | event | state | unwanted | optional.
To take one out: `remove-requirement <section> <n>` / `remove-criterion <n>`
(the criteria after it renumber; write removals highest number first).
append-* ops resolve numbering/position at APPLY time, so several open
changes appending to the same spec never collide on numbers — order of
application decides.

For REMOVED: the body may be empty; on apply, the target spec file is
deleted and the capability is recorded in the change archive only.
-->

---

<!-- delta body below -->

```ops
bump-version minor
append-requirement ubiquitous: O sistema deve guardar as telas do sistema testado com elementos nomeados, e os passos dos testes devem apontar para eles.
append-requirement ubiquitous: O sistema deve localizar um elemento por papel e nome, rótulo, texto ou identificador de teste, nessa ordem, e usar CSS só quando nenhum deles o identifica sozinho.
append-requirement event: Quando o usuário corrige um elemento de uma tela, o sistema deve aplicar a correção a todos os testes e fluxos que o usam.
append-requirement event: Quando o usuário monta um teste, o sistema deve permitir escolher tela, elemento, ação e valor sem escrever seletor nem código.
append-requirement event: Quando o usuário grava a partir de um passo, o sistema deve inserir as ações gravadas naquele ponto do teste.
append-requirement event: Quando o usuário pede para conferir um elemento, o sistema deve destacá-lo na página aberta ou informar por que não o encontrou, e guardar na tela se ele está estável, frágil ou não achado.
append-requirement event: Quando existem testes sem telas, o sistema deve propor telas e elementos a partir deles e aplicar só o que o usuário confirmar.
append-requirement event: Quando o usuário salva um teste sem nenhuma conferência, o sistema deve avisar que ele não confere nada e permitir salvar.
append-requirement event: Quando o usuário executa ou agenda uma suíte, o sistema deve executar os testes que têm as etiquetas dela.
append-requirement unwanted: O sistema não deve apagar um elemento em uso sem mostrar quais testes e fluxos dependem dele.
append-requirement unwanted: O sistema não deve alterar um teste salvo ao organizar telas sem a confirmação do usuário.
append-criterion [verified] A gravação de um botão com nome gera um localizador por papel e nome, e o código exportado usa getByRole — verified by `test/locators.test.ts`
append-criterion [verified] Um localizador que encontra mais de um elemento é trocado pelo próximo da ordem ou completado até ser único — verified by `test/locators.test.ts`
append-criterion [verified] Corrigir um elemento corrige os testes e fluxos que o usam — verified by `test/screens.test.ts`
append-criterion [verified] Os testes de versões anteriores executam sem conversão, e o perfil leva e traz as telas — verified by `test/profile.test.ts`
append-criterion [verified] Um teste montado só com escolhas na interface passa na execução — verified by `test/e2e-builder.test.ts`
append-criterion [verified] Um trecho gravado entra no ponto escolhido do teste — verified by `test/e2e-builder.test.ts`
append-criterion [verified] Conferir uma tela mostra quais elementos estão estáveis, frágeis e não achados — verified by `test/e2e-builder.test.ts`
append-criterion [verified] Reordenar passos funciona só com o teclado — verified by `test/e2e-builder.test.ts`
append-criterion [verified] Excluir um elemento em uso mostra os testes afetados e pede confirmação — verified by `test/e2e-builder.test.ts`
append-criterion [verified] Uma suíte executa só os testes com as etiquetas dela — verified by `test/e2e-builder.test.ts`
```
