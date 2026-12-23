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
append-requirement event: Quando a pessoa pede o emulador, o sistema deve baixar a versão oficial do Google, conferi-la antes do uso e continuar um download interrompido de onde parou.
append-requirement event: Quando a pessoa liga o emulador, o sistema deve esperar o Android dele responder e mostrar a tela como a de um celular.
append-requirement event: Quando falta a virtualização do Windows, o sistema deve avisar antes de baixar o arquivo maior e mostrar como ligá-la.
append-requirement event: Quando a pessoa remove o emulador, o sistema deve apagar tudo o que ele ocupa no disco, depois de confirmar.
append-requirement event: Quando o SentinelQA fecha, o sistema deve desligar o emulador que ele abriu.
append-requirement unwanted: O sistema não deve começar o download do emulador sem espaço livre suficiente no disco.
append-criterion [verified] O emulador é baixado, conferido, instalado e removido por inteiro, e um arquivo diferente do oficial é descartado — verified by `test/emulator.test.ts`
append-criterion [verified] Um download interrompido continua de onde parou — verified by `test/emulator.test.ts`
append-criterion [verified] A falta de virtualização ou de espaço aparece antes do arquivo maior, com a orientação — verified by `test/emulator.test.ts`, `test/e2e-emulator.test.ts`
append-criterion [verified] O emulador liga, abre a tela sozinho, desliga pelo menu e fecha com o SentinelQA — verified by `test/e2e-emulator.test.ts`
bump-version minor
```
