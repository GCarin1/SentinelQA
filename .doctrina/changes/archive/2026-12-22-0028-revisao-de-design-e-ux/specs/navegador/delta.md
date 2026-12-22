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
bump-version minor
append-requirement state: Enquanto nenhum site estiver aberto, o sistema deve exibir a tela inicial com um campo de endereço no lugar do site.
append-requirement event: Quando o usuário recolhe ou redimensiona o painel de rede e console, o sistema deve ajustar o site ao espaço livre e lembrar a escolha.
append-requirement unwanted: O sistema não deve exibir um aviso atrás do site aberto.
append-criterion [verified] Sem site aberto, a camada do site fica oculta e a tela inicial abre o endereço informado — verified by `test/e2e-ui.test.ts`
append-criterion [verified] Com o painel aberto, redimensionado ou recolhido, a posição do site coincide com a área reservada a ele — verified by `test/e2e-ui.test.ts`
append-criterion [verified] O aviso no Navegador aparece abaixo do site, com o painel aberto ou recolhido — verified by `test/e2e-ui.test.ts`
```
