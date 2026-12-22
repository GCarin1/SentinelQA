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
append-requirement event: Quando a pessoa escolhe o perfil do SentinelQA no Chrome ou no Edge instalado, o sistema deve manter o login entre execuções em uma pasta própria, separada do perfil do dia a dia.
append-requirement event: Quando a pessoa apaga o perfil do SentinelQA, o sistema deve remover os logins guardados nele.
append-requirement state: Enquanto o perfil estiver aberto, o sistema deve recusar outro uso dele e dizer o que fazer.
append-requirement unwanted: O sistema não deve incluir o perfil do SentinelQA na exportação nem usá-lo em um teste de sessão limpa.
append-criterion [verified] A pessoa entra uma vez e os testes e agentes seguintes começam dentro do sistema, mesmo com cookie sem validade — verified by `test/e2e-profile-login.test.ts`
append-criterion [verified] Um teste de sessão limpa não usa o perfil, e apagá-lo tira o login — verified by `test/e2e-profile-login.test.ts`
append-criterion [verified] O aplicativo fecha sem esperar a janela do perfil — verified by `test/e2e-profile-login.test.ts`
bump-version minor
```
