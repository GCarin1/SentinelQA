# Spec Delta — capability: modo-agente

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/modo-agente/spec.md`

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
append-requirement event: Quando o usuário orienta um agente em execução, o sistema deve entregar a orientação só a esse agente.
append-requirement state: Enquanto houver agentes em execução, o sistema deve permitir iniciar outros em navegadores e viewports diferentes.
append-requirement unwanted: O agente não deve abrir endereços nem enviar requisições diretas a servidores que não estejam no pedido nem sejam usados pela página testada.
replace-requirement event 1: Quando o usuário faz um pedido ao agente, o sistema deve permitir que o agente navegue e interaja com a página no navegador escolhido pelo usuário.
cite-criterion 1: test/e2e-agent.test.ts
cite-criterion 2: test/e2e-agent.test.ts
cite-criterion 3: test/e2e-agent.test.ts
replace-section Maturity: **MVP (committed):** conversa, ações no navegador escolhido, exploração com teste salvo e até seis agentes em paralelo. **Future (aspirational, not committed):** reaproveitar o login entre navegadores.
set-criterion 1: verified
set-criterion 2: verified
set-criterion 3: verified
append-criterion [verified] Três agentes trabalham ao mesmo tempo em navegadores e viewports diferentes, e cada um salva o próprio teste — verified by `test/e2e-parallel.test.ts`
append-criterion [verified] Um pedido para sair do sistema testado é bloqueado com o motivo — verified by `test/e2e-agent.test.ts`
set-header Implementation: verified — e2e em Linux; falta uso em Windows
bump-version minor
```
