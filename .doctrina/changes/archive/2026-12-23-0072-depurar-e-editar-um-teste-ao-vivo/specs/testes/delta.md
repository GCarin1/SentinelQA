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
append-requirement event: Quando a pessoa depura um teste, o sistema deve abrir a página ao lado dos passos e executar um passo a cada pedido dela.
append-requirement state: Enquanto a depuração está parada, o sistema deve deixar incluir, editar, mover e tirar passos, e usar a versão da tela no próximo avanço.
append-requirement event: Quando um passo falha na depuração, o sistema deve parar nele, mostrar o motivo e deixar corrigir e tentar de novo sem recomeçar.
append-requirement event: Quando a pessoa pausa a depuração, o sistema deve interromper o passo em andamento sem marcá-lo como falho.
append-requirement unwanted: A depuração não deve mudar o último resultado, o histórico nem as imagens aprovadas do teste.
append-criterion [verified] Nenhum passo roda antes do pedido, e uma falha é corrigida e refeita na mesma página aberta — verified by `test/e2e-debug.test.ts`
append-criterion [verified] Um elemento escolhido na página e uma conferência entram no ponto em que a execução parou, e salvar não a encerra — verified by `test/e2e-debug.test.ts`
append-criterion [verified] Incluir, tirar ou mover um passo mantém o ponto da execução — verified by `test/debugging.test.ts`
bump-version minor
```
