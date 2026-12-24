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
append-requirement ubiquitous: O sistema deve permitir que o usuário defina palavras que o agente não pode acionar e os sites em que ele pode entrar.
append-requirement event: Quando o agente ou a IDE tenta acionar um elemento cujo nome tem uma palavra proibida, o sistema deve recusar a ação, conferindo o nome lido na página e o rótulo informado pela IA.
append-requirement event: Quando o agente chega a um site que não está na lista, o sistema deve voltar, registrar a recusa e não enviar o conteúdo dele à IA.
append-requirement event: Quando o usuário libera uma ação recusada, o sistema deve permitir só aquela ação, uma vez.
append-requirement event: Quando o pedido ao agente cita uma palavra proibida, o sistema deve avisar antes de começar.
append-requirement unwanted: O sistema não deve liberar uma ação recusada por um texto da página, uma resposta da IA, uma orientação escrita ou um pedido da IDE.
append-requirement unwanted: O sistema não deve aplicar os limites do agente a um teste salvo executado pelo usuário.
append-criterion [verified] Botão só com ícone, rótulo diferente, Enter, fluxo salvo, link, redirecionamento, nova aba e requisição são barrados — verified by `test/e2e-agent-limits.test.ts`
append-criterion [verified] Só o botão de liberar libera, e por uma vez — verified by `test/e2e-agent-limits.test.ts`
append-criterion [verified] Os limites valem no aplicativo Android — verified by `test/e2e-android-limits.test.ts`
append-criterion [verified] A palavra vale inteira, sem diferenciar maiúsculas e acentos, e o site vale com a porta — verified by `test/agent-limits.test.ts`
bump-version minor
```
