# Spec Delta — capability: navegador

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/navegador/spec.md`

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
append-requirement event: Quando o usuário muda pela tela o valor de um item, o sistema deve achar a API que o fornece, simular a resposta com o valor novo, recarregar a página e dizer se ele apareceu.
append-requirement event: Quando a origem do valor não é evidente, o sistema deve perguntar à IA qual campo o fornece, com os dados sensíveis cobertos quando o mascaramento está ligado, e conferir a resposta antes de simular.
append-requirement unwanted: O sistema não deve simular uma API que atende a pedidos diferentes no mesmo endereço, nem enviar de novo um formulário para mostrar um valor.
append-criterion [verified] Um valor de origem evidente muda sem IA, e uma segunda mudança se soma à primeira — verified by `test/e2e-change-value.test.ts`
append-criterion [verified] A IA acha o campo que a tela mostra de outro jeito, sem receber dados pessoais — verified by `test/e2e-change-value.test.ts`
append-criterion [verified] Um texto fixo, uma chamada compartilhada e uma senha são recusados com o motivo — verified by `test/e2e-change-value.test.ts`
bump-version minor
```
