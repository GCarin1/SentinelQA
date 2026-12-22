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
append-requirement event: Quando o sistema testado exige um login que só a pessoa pode fazer, o agente deve parar, dizer o que falta e continuar quando ela avisar que terminou.
append-requirement event: Quando a pessoa entra no sistema durante a espera, o sistema deve manter esse login nos cenários seguintes da mesma execução, sem gravá-lo em disco.
append-requirement unwanted: O sistema não deve ler a página enquanto a pessoa entra, nem enviar à IA o que ela digitou ou as chamadas que falharam nesse período.
append-criterion [verified] O agente espera a pessoa entrar, continua no mesmo login e a IA não recebe o que ela digitou — verified by `test/e2e-login-wait.test.ts`
append-criterion [verified] Com a janela oculta, o agente explica o motivo em vez de esperar — verified by `test/e2e-login-wait.test.ts`
bump-version minor
```
