# Spec Delta — capability: aplicativo-android

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/aplicativo-android/spec.md`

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
append-requirement event: Quando o usuário verifica a acessibilidade do aplicativo, o sistema deve listar por gravidade os problemas da tela aberta, mostrar cada elemento nela e permitir relatar um bug com a imagem.
append-requirement unwanted: Se a imagem da tela não puder ser lida, então o sistema deve avisar que o contraste não foi medido.
append-criterion [verified] Um problema da tela é destacado no celular e vira bug com o que corrigir — verified by `test/e2e-app-accessibility.test.ts`
append-criterion [verified] Nome, rótulo, área de toque na densidade do aparelho, nome repetido e contraste são conferidos sem acusar item cortado, desligado ou de outro aplicativo — verified by `test/app-accessibility.test.ts`
append-criterion [verified] Uma tela protegida mostra o aviso e as outras regras continuam valendo — verified by `test/e2e-app-accessibility.test.ts`
bump-version minor
```
