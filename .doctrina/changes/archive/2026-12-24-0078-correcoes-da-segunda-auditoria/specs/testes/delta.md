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
append-requirement event: Quando a pessoa interrompe um teste, o sistema deve parar na hora, mesmo com uma página que não responde.
append-requirement event: Quando um teste de um grupo não pode começar, como por falta de um dado, o sistema deve executar os outros e dizer qual não começou e por quê.
append-requirement event: Quando a pessoa sai de um formulário de dado, ambiente ou suíte com mudanças, o sistema deve perguntar antes de perdê-las.
append-criterion [verified] Interromper encerra a execução com uma página parada — verified by `test/e2e-forms.test.ts`
append-criterion [verified] Um teste sem o dado preenchido não para o grupo — verified by `test/batch.test.ts`
append-criterion [verified] Os formulários perguntam antes de sair, e deixar de ser senha pede o valor de novo — verified by `test/e2e-forms.test.ts`
bump-version minor
```
