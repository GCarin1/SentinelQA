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
append-requirement event: Quando a pessoa pede a explicação de uma falha, o sistema deve mostrar a causa sugerida pela IA, a certeza, o motivo e os sinais, sem executar o teste de novo.
append-requirement event: Quando a pessoa escolhe a causa de uma falha, o sistema deve guardar a escolha com o resultado, até a próxima execução, e mostrar no relatório.
append-requirement unwanted: Se o teste rodou de novo enquanto a IA respondia, então o sistema deve descartar a resposta e avisar.
append-criterion [verified] O pedido leva os fatos sem dados sensíveis, e uma resposta fora do formato é recusada — verified by `test/failure.test.ts`
append-criterion [verified] A IA sugere, a pessoa decide, e a senha do teste não entra no resultado nem no pedido — verified by `test/e2e-failure-cause.test.ts`
bump-version minor
```
