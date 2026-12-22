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
bump-version minor
append-requirement event: Quando um teste tem o passo de acessibilidade, o sistema deve verificar a página ou o elemento no estado em que o teste os deixou e falhar se houver problema da gravidade escolhida ou maior que não foi aceito.
append-requirement event: Quando o passo de acessibilidade falha, o sistema deve listar a regra, os elementos e a correção, e permitir relatar cada problema como bug.
append-requirement event: Quando o usuário aceita um problema de acessibilidade, o sistema deve exigir o motivo, guardar quem aceitou e uma validade opcional, e continuar mostrando o problema no resultado.
append-requirement unwanted: O sistema não deve apresentar uma verificação automática sem problemas como prova de que a página é acessível.
append-criterion [verified] O passo encontra o mesmo problema no navegador embutido e no Chrome — verified by `test/e2e-a11y-step.test.ts`
append-criterion [verified] Um problema aceito com motivo não derruba o teste, e um novo ou com validade vencida derruba — verified by `test/a11y-step.test.ts`
append-criterion [verified] Um problema abaixo da gravidade escolhida aparece no resultado sem derrubar o teste — verified by `test/a11y-step.test.ts`
append-criterion [verified] Um problema do resultado vira bug com regra, elemento e correção — verified by `test/e2e-a11y-step.test.ts`
append-criterion [verified] O projeto exportado verifica com o mesmo nível, gravidade e problemas aceitos — verified by `test/a11y-step.test.ts`
```
