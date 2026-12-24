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
append-requirement ubiquitous: O sistema deve permitir que o usuário escolha uma conexão e um modelo para cada tarefa: relatar bug, corrigir teste, criar teste, explorar e só executar.
append-requirement event: Quando uma tarefa não tem escolha própria, o sistema deve usar a conexão e o modelo de sempre.
append-requirement event: Quando o usuário troca a IA na hora de usar, o sistema deve aplicar a troca só àquele pedido.
append-requirement event: Quando a conexão escolhida para uma tarefa não está pronta, o sistema deve informar o motivo e não enviar o pedido.
append-requirement unwanted: O sistema não deve trocar sozinho a conexão ou o modelo escolhido para uma tarefa.
append-requirement unwanted: O sistema não deve trocar a escolha por tarefa ao importar um perfil.
append-criterion [verified] Cada tarefa usa a sua escolha, e a sem escolha usa a de sempre — verified by `test/e2e-task-models.test.ts`
append-criterion [verified] Trocar a IA em um pedido não muda a preferência — verified by `test/e2e-task-models.test.ts`
append-criterion [verified] Conexão indisponível e uso só da IDE recusam com o motivo, sem enviar a outra IA — verified by `test/task-models.test.ts`
append-criterion [verified] O perfil não leva nem troca a escolha por tarefa — verified by `test/task-models.test.ts`
bump-version minor
```
