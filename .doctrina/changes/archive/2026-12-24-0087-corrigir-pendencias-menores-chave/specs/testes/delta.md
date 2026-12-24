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
append-requirement event: Quando chega o horário agendado e há outros testes em execução, o sistema deve esperar que terminem e então executar uma vez.
append-requirement event: Quando o usuário sai de uma mudança de nome não salva, o sistema deve perguntar antes de descartá-la.
append-requirement unwanted: O sistema não deve excluir só uma parte dos testes selecionados quando um deles não pode ser excluído.
append-criterion [verified] Um agendamento que coincide com testes em andamento roda uma vez depois deles — verified by `test/schedule.test.ts`
append-criterion [verified] A exclusão em grupo tira todos os testes ou nenhum — verified by `test/storage.test.ts`
append-criterion [verified] Sair com um nome novo não salvo pede confirmação — verified by `test/e2e-forms.test.ts`
bump-version minor
```
