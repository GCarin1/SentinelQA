# Spec Delta — capability: base-de-conhecimento

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/base-de-conhecimento/spec.md`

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
append-requirement event: Quando o agente comprova algo que poupa trabalho nos próximos pedidos, o sistema deve guardar a anotação como arquivo em uma pasta e fornecê-la aos agentes seguintes.
append-requirement event: Quando o usuário altera, apaga ou acrescenta uma anotação, no aplicativo ou na pasta, o sistema deve usar a versão dele e identificá-la como dele.
append-requirement event: Quando há um ambiente escolhido, o sistema deve oferecer ao agente os dados dele pelo nome, para preencher e criar registros sem pedir ao usuário.
append-requirement unwanted: O agente não deve alterar uma anotação que o usuário escreveu ou corrigiu.
append-requirement unwanted: O sistema não deve enviar à IA nem guardar em uma anotação o valor de um dado secreto.
append-criterion [verified] Uma anotação alterada por fora passa a ser da pessoa, e o agente não a sobrescreve — verified by `test/lessons.test.ts`
append-criterion [verified] O agente preenche com os dados do ambiente, guarda o que aprendeu, e o valor secreto não chega à IA — verified by `test/e2e-lessons.test.ts`
append-criterion [verified] O agente seguinte lê o que a pessoa corrigiu, acrescentou e pôs na pasta — verified by `test/e2e-lessons.test.ts`
bump-version minor
```
