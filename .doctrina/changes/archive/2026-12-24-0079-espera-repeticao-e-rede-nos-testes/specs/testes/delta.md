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
append-requirement ubiquitous: O sistema deve permitir que o usuário defina o tempo de espera dos passos, com um valor próprio por ambiente que vale mais que o geral.
append-requirement ubiquitous: O sistema deve permitir que o usuário escolha a rede do navegador entre normal, lenta e sem conexão, no teste e no navegador embutido.
append-requirement event: Quando um teste falha e a repetição está ligada, o sistema deve executá-lo de novo até o limite escolhido, guardar uma execução só e manter a primeira falha.
append-requirement event: Quando um teste passa só na repetição, o sistema deve contá-lo como aprovado e indicar que ele é instável.
append-requirement unwanted: O sistema não deve repetir um teste quando falta algo que só a pessoa resolve, nem depois que a pessoa interrompe.
append-requirement unwanted: O sistema não deve deixar a rede escolhida para um teste valendo no navegador depois que ele termina ou é interrompido.
append-criterion [verified] A espera do ambiente vale mais que a geral, e a página que não abre diz o prazo — verified by `test/e2e-execution.test.ts`
append-criterion [verified] A repetição guarda uma execução e a primeira falha, e não repete o que só a pessoa resolve — verified by `test/execution.test.ts`
append-criterion [verified] A rede muda de verdade, aparece na tela e volta ao normal no fim — verified by `test/e2e-execution.test.ts`
bump-version minor
```
