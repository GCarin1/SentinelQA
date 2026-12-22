# Spec Delta — capability: conectores-de-agente

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/conectores-de-agente/spec.md`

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
append-requirement event: Quando uma conexão informa o consumo, o sistema deve registrar os tokens de entrada, de saída e reaproveitados do cache informados por ela.
append-requirement event: Quando o agente conversa com a API da Anthropic, o sistema deve marcar o começo fixo do pedido para reaproveitamento entre rodadas.
append-requirement unwanted: O sistema não deve guardar no registro de consumo o texto do pedido, a resposta ou a chave.
append-criterion [verified] Cada conexão registra o consumo que informou, e a ausência dele não vira zero — verified by `test/api-connectors.test.ts`, `test/connectors.test.ts`
append-criterion [verified] O pedido à Anthropic leva a marca de cache no fim da parte fixa, e só no agente — verified by `test/api-connectors.test.ts`
bump-version minor
```
