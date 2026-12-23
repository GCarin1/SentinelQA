# Spec Delta — capability: distribuicao

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/distribuicao/spec.md`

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
append-requirement event: Quando o usuário instala pelo terminal do Windows com uma desinstalação em andamento, o sistema deve esperar que ela termine antes de instalar.
append-requirement event: Quando a instalação pelo terminal do Windows termina, o sistema deve conferir os arquivos essenciais e informar o que falta.
append-requirement unwanted: O sistema não deve deixar de abrir porque faltam os arquivos usados só no Android.
append-criterion [unverified] No Windows, o comando de instalação executado logo depois de desinstalar deixa um aplicativo que abre.
append-criterion [verified] Sem os arquivos de fora do pacote, o aplicativo pede para instalar de novo em vez de mostrar o erro do arquivo — verified by `test/installed.test.ts`
bump-version minor
```
