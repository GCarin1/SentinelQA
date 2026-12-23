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
append-requirement event: Quando o usuário escolhe um aplicativo Android em vez de um site, o sistema deve permitir que o agente o use no celular conectado e salve um teste por cenário.
append-requirement event: Quando o agente observa um defeito em um aplicativo, o sistema deve anotá-lo na conversa, com a severidade, sem criar um bug.
append-requirement unwanted: O agente não deve abrir um aplicativo diferente do escolhido, nem enviar à IA o que aparece em outros aplicativos do celular.
append-requirement unwanted: O sistema não deve enviar à IA o que está escrito em um campo de senha do aplicativo.
append-criterion [verified] O agente usa o aplicativo no celular, anota o defeito e salva um teste que passa sem chamar a IA — verified by `test/e2e-android-agent.test.ts`
append-criterion [verified] O elemento achado depois de rolar entra no teste com a rolagem até ele — verified by `test/e2e-android-agent.test.ts`
append-criterion [verified] Abrir outro aplicativo é recusado com o motivo — verified by `test/e2e-android-agent.test.ts`
append-criterion [verified] A senha e o conteúdo de outros aplicativos ficam fora do pedido à IA — verified by `test/app-agent.test.ts`, `test/e2e-android-agent.test.ts`
bump-version minor
```
