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
append-requirement event: Quando um arrasto não termina em outro elemento durante a gravação, o sistema deve avisar que ele não foi gravado.
append-requirement unwanted: O sistema não deve salvar um passo que arrasta sem o passo seguinte dizer onde soltar.
append-criterion [verified] Duplo clique, item que só aparece com o mouse, arrasto por código e arrasto nativo são gravados e se repetem no embutido e no Chrome — verified by `test/e2e-record-gaps.test.ts`
append-criterion [verified] O projeto exportado repete os passos do mouse — verified by `test/e2e-project-run.test.ts`
replace-requirement event 66: Quando o usuário dá um duplo clique, arrasta um elemento até outro ou aciona um item que a página só mostra com o mouse em cima durante a gravação, o sistema deve gravar os passos que repetem a ação.
bump-version minor
```
