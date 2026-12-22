# Spec Delta — capability: distribuicao

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/distribuicao/spec.md`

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
replace-requirement event 4: Quando o usuário aciona o botão de atualização, o sistema deve baixar a versão nova enquanto ele continua trabalhando.
append-requirement event: Quando a versão nova está baixando, o sistema deve mostrar o progresso em uma barra no lugar do botão.
append-requirement event: Quando a versão nova termina de baixar, o sistema deve oferecer o botão de reiniciar e aplicá-la quando o usuário o acionar ou fechar o aplicativo.
append-requirement unwanted: O sistema não deve reiniciar para atualizar sem o pedido do usuário nem com um agente ou teste em execução.
append-criterion [verified] O download termina sem reiniciar, e só o segundo acionamento instala — verified by `test/updater.test.ts`
append-criterion [verified] A faixa mostra a barra e depois o botão de reiniciar — verified by `test/e2e-lessons.test.ts`
bump-version minor
```
