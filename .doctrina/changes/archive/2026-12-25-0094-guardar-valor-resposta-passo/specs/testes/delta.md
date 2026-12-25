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
append-requirement event: Quando um passo de API guarda um campo da resposta com um nome, o sistema deve usar o valor nos passos seguintes do mesmo cenário em que o nome aparece entre < e >.
append-requirement unwanted: O sistema não deve mostrar em mensagens, nem deixar a IA digitar em um campo comum, um valor guardado que tem nome de senha.
append-requirement unwanted: O sistema não deve seguir com um passo que guarda um campo ausente ou vazio, nem aceitar um nome que já é de um dado ou de uma coluna.
append-criterion [verified] O valor guardado entra no endereço, no corpo e nas conferências, e um segredo não aparece no erro — verified by `test/keep-value.test.ts`
append-criterion [verified] A pessoa guarda um valor no editor, o usa no passo seguinte e vê o motivo quando o campo não existe — verified by `test/e2e-api.test.ts`
append-criterion [verified] O projeto exportado repete a chamada com o valor guardado — verified by `test/e2e-project-run.test.ts`
bump-version minor
```
