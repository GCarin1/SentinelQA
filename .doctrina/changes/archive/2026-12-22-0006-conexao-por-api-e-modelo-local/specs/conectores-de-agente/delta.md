# Spec Delta — capability: conectores-de-agente

**Operation:** MODIFIED
**Target spec on apply:** `.doctrina/specs/conectores-de-agente/spec.md`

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
set-header Implementation: partial — assinatura, API e modelo local; falta teste do Cursor, das APIs e dos modelos locais reais
bump-version minor
set-criterion 4: verified
cite-criterion 4: test/e2e-ide.test.ts
append-requirement event: Quando o usuário escolhe a conexão por API, o sistema deve conectar à Anthropic ou a um servidor compatível com a API da OpenAI.
append-requirement unwanted: O sistema não deve devolver uma chave guardada à interface.
append-requirement unwanted: O sistema não deve enviar uma chave por conexão sem criptografia para outro computador.
append-criterion [verified] As conexões por API e modelo local usam o modelo escolhido e mostram o motivo quando falham — verified by `test/api-connectors.test.ts`
append-criterion [verified] Sem cofre no sistema, a chave não é gravada — verified by `test/api-connectors.test.ts`
append-requirement event: Quando o endereço do servidor muda para outro, o sistema deve apagar a chave guardada para o anterior.
append-criterion [verified] Trocar de servidor apaga a chave do servidor anterior — verified by `test/e2e-ide.test.ts`
append-criterion [verified] A chave não volta em mensagens de erro nem segue um redirecionamento para outro servidor — verified by `test/api-connectors.test.ts`
```
