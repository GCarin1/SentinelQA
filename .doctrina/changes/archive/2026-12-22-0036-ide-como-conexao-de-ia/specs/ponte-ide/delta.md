# Spec Delta — capability: ponte-ide

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/ponte-ide/spec.md`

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
replace-requirement event 1: Quando o agente da IDE entra em escuta, o sistema deve entregar a ele o próximo pedido do aplicativo e encerrar a escuta depois de 5 minutos sem pedido.
replace-requirement event 3: Quando o agente da IDE responde a um pedido, o sistema deve exibir o resultado na tela em que o pedido foi feito.
replace-requirement event 5: Quando a IDE se desconecta com um pedido em andamento, o sistema deve devolver o pedido à espera e fechar o navegador dela.
replace-requirement event 8: Quando há mais de uma IDE conectada, o sistema deve permitir escolher qual delas recebe o pedido.
replace-requirement unwanted 3: O sistema não deve entregar a uma IDE o pedido destinado a outra.
replace-criterion 3: [verified] Um bug enviado à IDE volta com título e descrição escritos por ela, para revisão — verified by `test/e2e-ide.test.ts`
replace-criterion 6: [verified] O navegador da IDE pode ser interrompido no aplicativo, e o pedido volta à espera quando a IDE fecha — verified by `test/e2e-ide.test.ts`
replace-criterion 11: [verified] Com duas IDEs conectadas, só a escolhida recebe o pedido — verified by `test/e2e-agent-control.test.ts`
replace-section Maturity: **MVP (committed):** servidor MCP local, escuta de pedidos e registro em Cursor, VS Code e Claude Code. **Future (aspirational, not committed):** extensão do VS Code que inicia a escuta sem confirmação no chat.
bump-version minor
```
