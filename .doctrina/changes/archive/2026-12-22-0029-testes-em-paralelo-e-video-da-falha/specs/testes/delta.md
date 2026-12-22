# Spec Delta — capability: testes

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/testes/spec.md`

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
append-requirement event: Quando o usuário executa vários testes em navegador externo, o sistema deve rodar ao mesmo tempo o número de testes escolhido e mostrar o andamento do grupo.
append-requirement event: Quando o usuário interrompe a execução em grupo, o sistema deve encerrar os testes em andamento e não iniciar os que faltam.
append-requirement event: Quando um teste falha em navegador externo com a gravação ligada, o sistema deve guardar o vídeo da execução e permitir ver e salvar em arquivo.
append-requirement unwanted: O sistema não deve manter o vídeo de um teste que passou, foi editado ou foi excluído.
append-criterion [verified] A execução em grupo respeita o número escolhido e informa quantos terminaram e falharam — verified by `test/batch.test.ts`
append-criterion [verified] Interromper o grupo encerra os testes em andamento e deixa os demais sem executar — verified by `test/e2e-video.test.ts`
append-criterion [verified] Um teste que falha no Chrome guarda um vídeo que o aplicativo reproduz e salva em arquivo — verified by `test/e2e-video.test.ts`
append-criterion [verified] O vídeo é apagado quando o teste passa, é editado ou é excluído — verified by `test/failure-image.test.ts`
bump-version minor
```
