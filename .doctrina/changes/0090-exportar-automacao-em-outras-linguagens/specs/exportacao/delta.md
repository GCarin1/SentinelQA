# Spec Delta — capability: exportacao

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/exportacao/spec.md`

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
append-requirement event: Quando o usuário exporta testes, o sistema deve oferecer TypeScript com Playwright, Python com Playwright, Python com Selenium, Ruby com Selenium, JavaScript com Cypress e Robot Framework.
append-requirement event: Quando o usuário escolhe uma linguagem diferente de TypeScript, o sistema deve gravar uma pasta nova pronta para rodar, com os testes escolhidos, os fluxos que eles usam, os ambientes e as instruções.
append-requirement event: Quando um teste tem um passo que a ferramenta escolhida não faz, o sistema deve exportá-lo marcado para pular e mostrar o motivo.
append-requirement unwanted: O sistema não deve gravar no código exportado uma senha, nem um dado que os testes escolhidos não usam.
append-requirement unwanted: O sistema não deve exportar um teste incompleto como se ele conferisse tudo.
append-criterion Cada linguagem recebe os testes de site, sem senha, com arquivos que ela aceita, e o que ela não faz sai marcado para pular — verified by `test/automation-code.test.ts`
append-criterion A tela exporta os testes listados em Ruby e lembra a linguagem escolhida — verified by `test/e2e-tests-list.test.ts`
bump-version minor
```
