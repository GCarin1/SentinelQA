# Spec Delta — capability: modo-agente

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/modo-agente/spec.md`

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
append-requirement event: Quando o sistema envia um pedido à IA, o sistema deve limitar o tamanho dele ao teto de tokens escolhido para a conexão.
append-requirement event: Quando o que está salvo não cabe no teto, o sistema deve escolher o que tem mais a ver com o pedido e avisar o que ficou de fora.
append-requirement event: Quando as instruções da pessoa ou os elementos da tela não cabem no teto, o sistema deve recusar o pedido com o motivo, em vez de cortá-los.
append-criterion [verified] Com o aplicativo cheio, o pedido cabe no teto e mantém o que tem a ver com ele — verified by `test/budget.test.ts`
append-criterion [verified] Entre rodadas, o começo do pedido é igual — verified by `test/budget.test.ts`
append-criterion [verified] O usuário muda o limite na tela, e o agente avisa o que ficou de fora — verified by `test/e2e-lessons.test.ts`
bump-version minor
```
