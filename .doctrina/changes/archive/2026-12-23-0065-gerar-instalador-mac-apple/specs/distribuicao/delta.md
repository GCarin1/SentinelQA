# Spec Delta — capability: distribuicao

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/distribuicao/spec.md`

<!-- RANKED GUESS — no --capability was given. `doctrina work` picked
     `distribuicao` by deterministic term overlap (score 76, beating `perfil` (21)).
     It is a hint, never a decision (ADR 0005). If it is the wrong
     capability, delete this folder and write the right one instead:
         rm -r .doctrina/changes/0065-gerar-instalador-mac-apple/specs/distribuicao
         .doctrina/changes/0065-gerar-instalador-mac-apple/specs/<capability>/delta.md
     If it is right, `doctrina change delta` confirms it: writing the first
     op removes this comment. Do not delete it by hand. -->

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
append-requirement ubiquitous: O sistema deve gerar os instaladores do Mac para os dois processadores sem depender de uma máquina com Apple Silicon.
append-requirement event: Quando a versão traz um instalador de Apple Silicon que não foi aberto em um Mac com esse processador, as notas devem dizer isso.
replace-criterion 13: [unverified] Antes de cada publicação, o aplicativo instala e abre em um Mac com Intel, e o instalador de Apple Silicon tem a assinatura, o processador e a versão conferidos.
append-criterion [verified] As notas dizem que o instalador de Apple Silicon não foi aberto antes de publicar — verified by `test/release.test.ts`
bump-version minor
```
