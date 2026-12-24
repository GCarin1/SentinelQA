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
append-requirement unwanted: O sistema não deve tratar como servidor do pedido um endereço de e-mail, uma frase sem espaço depois do ponto ou o nome de um arquivo.
append-requirement event: Quando o usuário orienta ou pede para concluir na última rodada, o sistema deve dar mais uma rodada ao agente.
append-requirement event: Quando o agente já está concluindo, o sistema deve recusar uma nova orientação e informar o motivo.
append-requirement event: Quando a IDE pede para encerrar com uma orientação ainda não lida, o sistema deve devolver a orientação e manter o navegador aberto.
append-criterion [verified] Um endereço sem http ou com barras duplas não leva o agente a outro servidor, e um e-mail no pedido não troca o site em teste — verified by `test/e2e-agent-orders.test.ts`
append-criterion [verified] Orientação e conclusão na última rodada são atendidas, e um agente interrompido durante a abertura termina — verified by `test/e2e-agent-orders.test.ts`
bump-version patch
```
