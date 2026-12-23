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
append-requirement event: Quando a pessoa escolhe o Edge ou o Chrome já aberto e o acesso está desligado nele, o sistema deve mostrar como ligá-lo, sem ligá-lo sozinho.
append-requirement event: Quando o navegador aberto autoriza a ligação, o agente, a execução e a gravação de testes devem usar abas novas, com a sessão que a pessoa já tem nele.
append-requirement event: Quando a pessoa desliga a ligação ou fecha o SentinelQA, o sistema deve fechar as abas que abriu e manter o navegador e as outras abas como estavam.
append-requirement state: Enquanto o sistema está ligado ao navegador aberto, a interface deve mostrar isso com a opção de desligar.
append-requirement unwanted: O sistema não deve ler, mudar nem fechar uma aba que não abriu.
append-requirement unwanted: O sistema não deve contornar uma política da empresa que impede a ligação; deve explicar o motivo.
append-requirement unwanted: O sistema não deve oferecer o navegador aberto a um teste que exige começar sem login.
append-criterion [verified] Sem a autorização da pessoa, nada é executado e a tela explica o que falta — verified by `test/e2e-open-browser.test.ts`
append-criterion [verified] O teste roda em uma aba nova com a sessão existente, e as outras abas continuam iguais — verified by `test/open-browser.test.ts`
append-criterion [verified] Desligar fecha só as abas do SentinelQA, e o navegador continua aberto — verified by `test/open-browser.test.ts`
bump-version minor
```
